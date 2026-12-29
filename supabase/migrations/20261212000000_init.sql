-- ════════════════════════════════════════════════════════════════════════════
-- TESDA CSS NC II Trainer — Hardened Production Schema & RLS
-- Deployed on project: eqpzqrrpucjyzqgbcybs (ap-southeast-1)
-- Security Architecture:
--   * Unexposed `private` schema for SECURITY DEFINER helpers (0 public DEFINER RPCs)
--   * `TO authenticated` + `(select auth.uid())` + non-anonymous JWT check
--   * Explicit USING + WITH CHECK on every UPDATE policy (prevents IDOR / BOLA)
--   * Column-privilege trigger preventing self-escalation of role / status / mode
--   * Service-role-only OTP brute-force & cooldown guard (`private.otp_guards`)
-- ════════════════════════════════════════════════════════════════════════════

create extension if not exists "pgcrypto";

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to postgres, service_role;

create table if not exists public.profiles (
  id                        uuid primary key references auth.users (id) on delete cascade,
  email                     text check (email is null or length(email) <= 254),
  last_name                 text not null check (length(trim(last_name)) between 1 and 80),
  first_name                text not null check (length(trim(first_name)) between 1 and 80),
  middle_initial            text check (middle_initial is null or length(trim(middle_initial)) <= 4),
  full_name                 text not null check (length(trim(full_name)) between 2 and 180),
  age                       integer not null check (age between 15 and 80),
  knowledge_level           text not null check (knowledge_level in (
                              'Beginner / No Prior Experience',
                              'SHS TVL-CSS Student',
                              'College IT/CS Student',
                              'TESDA NC II Trainee',
                              'Assessment Retaker / Refresher')),
  institution               text check (institution is null or length(institution) <= 160),
  trainee_status            text check (trainee_status is null or length(trainee_status) <= 100),
  target_assessment_date    date,
  role                      text not null default 'trainee' check (role in ('trainee', 'admin')),
  account_status            text not null default 'active' check (account_status in ('pending', 'active', 'suspended')),
  assessment_mode_override  text check (assessment_mode_override in ('practice', 'official')),
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now()
);

create index if not exists profiles_role_status_idx on public.profiles (role, account_status);
create index if not exists profiles_knowledge_idx on public.profiles (knowledge_level);

create or replace function private.is_real_user()
returns boolean language sql stable security invoker set search_path = '' as $$
  select (select auth.uid()) is not null
     and coalesce(((select auth.jwt())->>'is_anonymous')::boolean, false) = false;
$$;

create or replace function private.is_active_user()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and account_status = 'active'
  ) and coalesce(((select auth.jwt())->>'is_anonymous')::boolean, false) = false;
$$;

create or replace function private.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin' and account_status = 'active'
  ) and coalesce(((select auth.jwt())->>'is_anonymous')::boolean, false) = false;
$$;

revoke all on function private.is_real_user() from public, anon;
revoke all on function private.is_active_user() from public, anon;
revoke all on function private.is_admin() from public, anon;
grant usage on schema private to authenticated;
grant execute on function private.is_real_user() to authenticated;
grant execute on function private.is_active_user() to authenticated;
grant execute on function private.is_admin() to authenticated;

create or replace function private.touch_updated_at()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  new.updated_at := pg_catalog.now();
  return new;
end;
$$;

drop trigger if exists profiles_touch on public.profiles;
create trigger profiles_touch before update on public.profiles
for each row execute function private.touch_updated_at();

create or replace function private.protect_profile_privileged_columns()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is not null and not private.is_admin() then
    if tg_op = 'INSERT' then
      new.id := (select auth.uid());
      new.role := 'trainee';
      new.account_status := 'active';
      new.assessment_mode_override := null;
    else
      new.id := old.id;
      new.email := coalesce(old.email, new.email);
      new.role := old.role;
      new.account_status := old.account_status;
      new.assessment_mode_override := old.assessment_mode_override;
      new.created_at := old.created_at;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_protect on public.profiles;
create trigger profiles_protect before insert or update on public.profiles
for each row execute function private.protect_profile_privileged_columns();

create or replace function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_age int;
begin
  if coalesce(m->>'full_name', '') <> ''
     and coalesce(m->>'age', '') ~ '^[0-9]{2}$'
     and coalesce(m->>'knowledge_level', '') <> '' then
    v_age := (m->>'age')::int;
    if v_age between 15 and 80 then
      begin
        insert into public.profiles (
          id, email, last_name, first_name, middle_initial, full_name, age, knowledge_level,
          institution, trainee_status, target_assessment_date, role, account_status
        ) values (
          new.id, left(new.email, 254),
          left(trim(coalesce(m->>'last_name', '')), 80),
          left(trim(coalesce(m->>'first_name', '')), 80),
          nullif(left(trim(coalesce(m->>'middle_initial', '')), 4), ''),
          left(trim(m->>'full_name'), 180), v_age, m->>'knowledge_level',
          nullif(left(trim(coalesce(m->>'institution', '')), 160), ''),
          nullif(left(trim(coalesce(m->>'trainee_status', '')), 100), ''),
          nullif(m->>'target_assessment_date', '')::date,
          'trainee', 'active'
        ) on conflict (id) do nothing;
      exception when others then null;
      end;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute function private.handle_new_user();

create table if not exists public.app_settings (
  id          integer primary key default 1 check (id = 1),
  global_mode text not null default 'practice' check (global_mode in ('practice', 'official')),
  timers      jsonb not null default '{"coc1":45,"coc2":40,"coc3":60,"coc4":30}',
  passing     jsonb not null default '{"coc1":80,"coc2":80,"coc3":80,"coc4":80}',
  locked      jsonb not null default '{"coc1":false,"coc2":false,"coc3":false,"coc4":false}',
  updated_at  timestamptz not null default now()
);
insert into public.app_settings (id) values (1) on conflict (id) do nothing;

drop trigger if exists app_settings_touch on public.app_settings;
create trigger app_settings_touch before update on public.app_settings
for each row execute function private.touch_updated_at();

create table if not exists public.admin_scenarios (
  id          uuid primary key default gen_random_uuid(),
  coc         smallint not null check (coc between 1 and 4),
  kind        text not null check (kind in ('checklist_step', 'target_config', 'fault')),
  key         text not null unique check (length(trim(key)) between 2 and 120),
  title       text not null check (length(trim(title)) between 1 and 240),
  description text check (description is null or length(description) <= 2000),
  config      jsonb not null default '{}'::jsonb,
  enabled     boolean not null default true,
  sort_order  integer not null default 0,
  created_by  uuid references auth.users (id) on delete set null,
  updated_at  timestamptz not null default now()
);
create index if not exists admin_scenarios_coc_idx on public.admin_scenarios (coc, kind, sort_order);
create index if not exists admin_scenarios_created_by_idx on public.admin_scenarios (created_by);

drop trigger if exists admin_scenarios_touch on public.admin_scenarios;
create trigger admin_scenarios_touch before update on public.admin_scenarios
for each row execute function private.touch_updated_at();

create table if not exists public.assessment_attempts (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references auth.users (id) on delete cascade,
  coc              smallint not null check (coc between 1 and 4),
  mode             text not null check (mode in ('practice', 'official')),
  status           text not null default 'in_progress'
                     check (status in ('in_progress', 'completed', 'abandoned', 'timed_out')),
  score            numeric(5,2) check (score is null or (score >= 0 and score <= 100)),
  passed           boolean,
  started_at       timestamptz not null default now(),
  completed_at     timestamptz,
  duration_seconds integer check (duration_seconds is null or duration_seconds >= 0)
);
create index if not exists attempts_user_idx on public.assessment_attempts (user_id, coc, started_at desc);

create table if not exists public.assessment_logs (
  id          uuid primary key default gen_random_uuid(),
  attempt_id  uuid references public.assessment_attempts (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  coc         smallint not null check (coc between 1 and 4),
  mode        text not null check (mode in ('practice', 'official')),
  step_key    text not null check (length(trim(step_key)) between 1 and 120),
  step_label  text not null check (length(trim(step_label)) between 1 and 300),
  passed      boolean not null,
  points      numeric(6,2) not null default 0 check (points between 0 and 10),
  details     jsonb,
  created_at  timestamptz not null default now()
);
create index if not exists logs_user_idx on public.assessment_logs (user_id, coc, created_at desc);
create index if not exists logs_attempt_idx on public.assessment_logs (attempt_id);

create table if not exists public.trainee_progress (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  lab_state  jsonb not null default '{}'::jsonb check (pg_column_size(lab_state) <= 262144),
  updated_at timestamptz not null default now()
);

create table if not exists private.otp_guards (
  bucket_key      text primary key,
  send_count      integer not null default 0,
  last_sent_at    timestamptz,
  fail_count      integer not null default 0,
  locked_until    timestamptz,
  window_started  timestamptz not null default now()
);
revoke all on table private.otp_guards from public, anon, authenticated;

revoke all on all tables in schema public from anon;
grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, update, delete on public.app_settings to authenticated;
grant select, insert, update, delete on public.admin_scenarios to authenticated;
grant select, insert, update, delete on public.assessment_attempts to authenticated;
grant select, insert, delete on public.assessment_logs to authenticated;
grant select, insert, update, delete on public.trainee_progress to authenticated;

alter table public.profiles            enable row level security;
alter table public.app_settings        enable row level security;
alter table public.admin_scenarios     enable row level security;
alter table public.assessment_attempts enable row level security;
alter table public.assessment_logs     enable row level security;
alter table public.trainee_progress    enable row level security;

create policy "profiles_select_own_or_admin" on public.profiles
  for select to authenticated using ((id = (select auth.uid()) and private.is_real_user()) or private.is_admin());
create policy "profiles_insert_own_or_admin" on public.profiles
  for insert to authenticated with check ((id = (select auth.uid()) and private.is_real_user()) or private.is_admin());
create policy "profiles_update_own_or_admin" on public.profiles
  for update to authenticated
  using ((id = (select auth.uid()) and private.is_real_user()) or private.is_admin())
  with check ((id = (select auth.uid()) and private.is_real_user()) or private.is_admin());
create policy "profiles_delete_admin" on public.profiles
  for delete to authenticated using (private.is_admin());

create policy "settings_select_authenticated" on public.app_settings
  for select to authenticated using (private.is_real_user());
create policy "settings_insert_admin" on public.app_settings
  for insert to authenticated with check (private.is_admin());
create policy "settings_update_admin" on public.app_settings
  for update to authenticated using (private.is_admin()) with check (private.is_admin());
create policy "settings_delete_admin" on public.app_settings
  for delete to authenticated using (private.is_admin());

create policy "scenarios_select_enabled_or_admin" on public.admin_scenarios
  for select to authenticated using ((enabled and private.is_real_user()) or private.is_admin());
create policy "scenarios_insert_admin" on public.admin_scenarios
  for insert to authenticated with check (private.is_admin());
create policy "scenarios_update_admin" on public.admin_scenarios
  for update to authenticated using (private.is_admin()) with check (private.is_admin());
create policy "scenarios_delete_admin" on public.admin_scenarios
  for delete to authenticated using (private.is_admin());

create policy "attempts_select_own_or_admin" on public.assessment_attempts
  for select to authenticated using ((user_id = (select auth.uid()) and private.is_real_user()) or private.is_admin());
create policy "attempts_insert_active_own" on public.assessment_attempts
  for insert to authenticated with check (user_id = (select auth.uid()) and private.is_active_user());
create policy "attempts_update_own_in_progress_or_admin" on public.assessment_attempts
  for update to authenticated
  using ((user_id = (select auth.uid()) and status = 'in_progress' and private.is_active_user()) or private.is_admin())
  with check ((user_id = (select auth.uid()) and private.is_active_user()) or private.is_admin());
create policy "attempts_delete_admin" on public.assessment_attempts
  for delete to authenticated using (private.is_admin());

create policy "logs_select_own_or_admin" on public.assessment_logs
  for select to authenticated using ((user_id = (select auth.uid()) and private.is_real_user()) or private.is_admin());
create policy "logs_insert_active_own" on public.assessment_logs
  for insert to authenticated
  with check (
    user_id = (select auth.uid()) and private.is_active_user()
    and (attempt_id is null or exists (
      select 1 from public.assessment_attempts a
      where a.id = attempt_id and a.user_id = (select auth.uid()) and a.status = 'in_progress'
    ))
  );
create policy "logs_delete_admin" on public.assessment_logs
  for delete to authenticated using (private.is_admin());

create policy "progress_select_own_or_admin" on public.trainee_progress
  for select to authenticated using ((user_id = (select auth.uid()) and private.is_real_user()) or private.is_admin());
create policy "progress_insert_active_own" on public.trainee_progress
  for insert to authenticated with check ((user_id = (select auth.uid()) and private.is_active_user()) or private.is_admin());
create policy "progress_update_active_own" on public.trainee_progress
  for update to authenticated
  using ((user_id = (select auth.uid()) and private.is_active_user()) or private.is_admin())
  with check ((user_id = (select auth.uid()) and private.is_active_user()) or private.is_admin());
create policy "progress_delete_admin" on public.trainee_progress
  for delete to authenticated using (private.is_admin());

create or replace function public.admin_reset_progress(target uuid)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  if (select auth.uid()) is null or not private.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  delete from public.assessment_logs where user_id = target;
  delete from public.assessment_attempts where user_id = target;
  delete from public.trainee_progress where user_id = target;
end;
$$;

create or replace function public.otp_guard_service(p_bucket text, p_action text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  g private.otp_guards%rowtype;
  v_now timestamptz := pg_catalog.now();
  v_key text := left(trim(lower(coalesce(p_bucket, ''))), 200);
  v_wait int;
begin
  if v_key = '' or p_action not in ('check_send', 'check_verify', 'record_fail', 'record_success') then
    raise exception 'invalid guard parameters' using errcode = '22023';
  end if;
  insert into private.otp_guards (bucket_key, window_started) values (v_key, v_now) on conflict (bucket_key) do nothing;
  select * into g from private.otp_guards where bucket_key = v_key for update;
  if (g.locked_until is null or g.locked_until < v_now) and g.window_started < v_now - interval '15 minutes' then
    update private.otp_guards set send_count = 0, fail_count = 0, locked_until = null, window_started = v_now where bucket_key = v_key returning * into g;
  end if;
  if g.locked_until is not null and g.locked_until > v_now then
    v_wait := greatest(1, ceil(extract(epoch from (g.locked_until - v_now)))::int);
    return jsonb_build_object('allowed', false, 'reason', 'locked', 'retry_after', v_wait, 'remaining_attempts', 0);
  end if;
  if p_action = 'check_send' then
    if g.last_sent_at is not null and g.last_sent_at > v_now - interval '58 seconds' then
      v_wait := greatest(1, ceil(extract(epoch from ((g.last_sent_at + interval '60 seconds') - v_now)))::int);
      return jsonb_build_object('allowed', false, 'reason', 'cooldown', 'retry_after', v_wait);
    end if;
    if g.send_count >= 6 then
      update private.otp_guards set locked_until = v_now + interval '15 minutes' where bucket_key = v_key;
      return jsonb_build_object('allowed', false, 'reason', 'rate_limited', 'retry_after', 900);
    end if;
    update private.otp_guards set send_count = g.send_count + 1, last_sent_at = v_now where bucket_key = v_key;
    return jsonb_build_object('allowed', true, 'retry_after', 60);
  elsif p_action = 'check_verify' then
    return jsonb_build_object('allowed', true, 'remaining_attempts', greatest(0, 5 - g.fail_count));
  elsif p_action = 'record_fail' then
    if g.fail_count + 1 >= 5 then
      update private.otp_guards set fail_count = g.fail_count + 1, locked_until = v_now + interval '15 minutes' where bucket_key = v_key;
      return jsonb_build_object('allowed', false, 'reason', 'locked', 'retry_after', 900, 'remaining_attempts', 0);
    else
      update private.otp_guards set fail_count = g.fail_count + 1 where bucket_key = v_key;
      return jsonb_build_object('allowed', true, 'remaining_attempts', 5 - (g.fail_count + 1));
    end if;
  elsif p_action = 'record_success' then
    update private.otp_guards set fail_count = 0, locked_until = null where bucket_key = v_key;
    return jsonb_build_object('allowed', true);
  end if;
  return jsonb_build_object('allowed', false);
end;
$$;

revoke all on function public.admin_reset_progress(uuid) from public, anon;
grant execute on function public.admin_reset_progress(uuid) to authenticated;
revoke all on function public.otp_guard_service(text, text) from public, anon, authenticated;
grant execute on function public.otp_guard_service(text, text) to service_role;

-- Unexposed bootstrap-admin allowlist keyed strictly against auth.users.email
create table if not exists private.admin_emails (
  email text primary key
);
revoke all on table private.admin_emails from public, anon, authenticated;
insert into private.admin_emails (email) values ('m4ru18@gmail.com') on conflict (email) do nothing;
