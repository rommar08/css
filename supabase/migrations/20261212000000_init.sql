-- ════════════════════════════════════════════════════════════════════════════
-- TESDA CSS NC II Trainer — initial schema
-- Tables: profiles, app_settings, admin_scenarios, assessment_attempts,
--         assessment_logs, trainee_progress  (all with Row-Level Security)
-- ════════════════════════════════════════════════════════════════════════════

create extension if not exists "pgcrypto";

-- ─── profiles ────────────────────────────────────────────────────────────────
create table if not exists public.profiles (
  id                        uuid primary key references auth.users (id) on delete cascade,
  email                     text,
  last_name                 text not null,
  first_name                text not null,
  middle_initial            text,
  full_name                 text not null check (length(trim(full_name)) > 0),
  age                       integer not null check (age between 15 and 80),
  knowledge_level           text not null check (knowledge_level in (
                              'Beginner / No Prior Experience',
                              'SHS TVL-CSS Student',
                              'College IT/CS Student',
                              'TESDA NC II Trainee',
                              'Assessment Retaker / Refresher')),
  institution               text,          -- optional
  trainee_status            text,          -- optional (batch / section)
  target_assessment_date    date,          -- optional
  role                      text not null default 'trainee' check (role in ('trainee', 'admin')),
  account_status            text not null default 'active' check (account_status in ('pending', 'active', 'suspended')),
  assessment_mode_override  text check (assessment_mode_override in ('practice', 'official')),
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now()
);

create index if not exists profiles_role_idx on public.profiles (role);
create index if not exists profiles_knowledge_idx on public.profiles (knowledge_level);

-- ─── helper: is_admin() (security definer avoids RLS recursion) ─────────────
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin' and account_status <> 'suspended'
  );
$$;

-- ─── updated_at trigger ─────────────────────────────────────────────────────
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists profiles_touch on public.profiles;
create trigger profiles_touch before update on public.profiles
for each row execute function public.touch_updated_at();

-- ─── guard: trainees cannot escalate their own role / status / mode ─────────
create or replace function public.protect_profile_privileged_columns()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    if tg_op = 'INSERT' then
      new.role := 'trainee';
      new.account_status := 'active';
      new.assessment_mode_override := null;
    else
      new.role := old.role;
      new.account_status := old.account_status;
      new.assessment_mode_override := old.assessment_mode_override;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_protect on public.profiles;
create trigger profiles_protect before insert or update on public.profiles
for each row execute function public.protect_profile_privileged_columns();

-- ─── auto-create profile from sign-up metadata (only when complete) ─────────
-- The registration form passes the trainee profile in options.data. If the
-- three required fields are present we create the row immediately; otherwise
-- the user is routed to the "Complete Your Trainee Profile" gate on login.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  if coalesce(m->>'full_name', '') <> ''
     and coalesce(m->>'age', '') ~ '^[0-9]+$'
     and coalesce(m->>'knowledge_level', '') <> '' then
    begin
      insert into public.profiles (
        id, email, last_name, first_name, middle_initial, full_name, age, knowledge_level,
        institution, trainee_status, target_assessment_date
      ) values (
        new.id, new.email,
        coalesce(m->>'last_name', ''), coalesce(m->>'first_name', ''), nullif(m->>'middle_initial', ''),
        m->>'full_name', (m->>'age')::int, m->>'knowledge_level',
        nullif(m->>'institution', ''), nullif(m->>'trainee_status', ''),
        nullif(m->>'target_assessment_date', '')::date
      )
      on conflict (id) do nothing;
    exception when others then
      -- Invalid metadata must never block sign-up; the onboarding gate handles it.
      null;
    end;
  end if;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

-- ─── app_settings (singleton row id = 1) ────────────────────────────────────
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
for each row execute function public.touch_updated_at();

-- ─── admin_scenarios (content CMS) ──────────────────────────────────────────
create table if not exists public.admin_scenarios (
  id          uuid primary key default gen_random_uuid(),
  coc         smallint not null check (coc between 1 and 4),
  kind        text not null check (kind in ('checklist_step', 'target_config', 'fault')),
  key         text not null unique,
  title       text not null,
  description text,
  config      jsonb not null default '{}'::jsonb,
  enabled     boolean not null default true,
  sort_order  integer not null default 0,
  created_by  uuid references auth.users (id) on delete set null,
  updated_at  timestamptz not null default now()
);
create index if not exists admin_scenarios_coc_idx on public.admin_scenarios (coc, kind, sort_order);

drop trigger if exists admin_scenarios_touch on public.admin_scenarios;
create trigger admin_scenarios_touch before update on public.admin_scenarios
for each row execute function public.touch_updated_at();

-- ─── assessment_attempts ────────────────────────────────────────────────────
create table if not exists public.assessment_attempts (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references auth.users (id) on delete cascade,
  coc              smallint not null check (coc between 1 and 4),
  mode             text not null check (mode in ('practice', 'official')),
  status           text not null default 'in_progress'
                     check (status in ('in_progress', 'completed', 'abandoned', 'timed_out')),
  score            numeric(5,2),
  passed           boolean,
  started_at       timestamptz not null default now(),
  completed_at     timestamptz,
  duration_seconds integer
);
create index if not exists attempts_user_idx on public.assessment_attempts (user_id, coc, started_at desc);

-- ─── assessment_logs (step-by-step PEC rubric) ──────────────────────────────
create table if not exists public.assessment_logs (
  id          uuid primary key default gen_random_uuid(),
  attempt_id  uuid references public.assessment_attempts (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  coc         smallint not null check (coc between 1 and 4),
  mode        text not null check (mode in ('practice', 'official')),
  step_key    text not null,
  step_label  text not null,
  passed      boolean not null,
  points      numeric(6,2) not null default 0,
  details     jsonb,
  created_at  timestamptz not null default now()
);
create index if not exists logs_user_idx on public.assessment_logs (user_id, coc, created_at desc);
create index if not exists logs_attempt_idx on public.assessment_logs (attempt_id);

-- ─── trainee_progress (persistent Virtual Computer + lab state) ─────────────
create table if not exists public.trainee_progress (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  lab_state  jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- ════════════════════════════════════════════════════════════════════════════
-- Row-Level Security
-- ════════════════════════════════════════════════════════════════════════════
alter table public.profiles            enable row level security;
alter table public.app_settings        enable row level security;
alter table public.admin_scenarios     enable row level security;
alter table public.assessment_attempts enable row level security;
alter table public.assessment_logs     enable row level security;
alter table public.trainee_progress    enable row level security;

-- profiles
drop policy if exists "profiles: read own or admin" on public.profiles;
create policy "profiles: read own or admin" on public.profiles
  for select using (id = auth.uid() or public.is_admin());

drop policy if exists "profiles: insert own" on public.profiles;
create policy "profiles: insert own" on public.profiles
  for insert with check (id = auth.uid() or public.is_admin());

drop policy if exists "profiles: update own or admin" on public.profiles;
create policy "profiles: update own or admin" on public.profiles
  for update using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());

drop policy if exists "profiles: admin delete" on public.profiles;
create policy "profiles: admin delete" on public.profiles
  for delete using (public.is_admin());

-- app_settings: everyone signed in may read; only admins write
drop policy if exists "settings: read" on public.app_settings;
create policy "settings: read" on public.app_settings
  for select using (auth.role() = 'authenticated');

drop policy if exists "settings: admin write" on public.app_settings;
create policy "settings: admin write" on public.app_settings
  for all using (public.is_admin()) with check (public.is_admin());

-- admin_scenarios: authenticated read (enabled or admin); admin write
drop policy if exists "scenarios: read" on public.admin_scenarios;
create policy "scenarios: read" on public.admin_scenarios
  for select using (auth.role() = 'authenticated' and (enabled or public.is_admin()));

drop policy if exists "scenarios: admin write" on public.admin_scenarios;
create policy "scenarios: admin write" on public.admin_scenarios
  for all using (public.is_admin()) with check (public.is_admin());

-- assessment_attempts
drop policy if exists "attempts: read own or admin" on public.assessment_attempts;
create policy "attempts: read own or admin" on public.assessment_attempts
  for select using (user_id = auth.uid() or public.is_admin());

drop policy if exists "attempts: insert own" on public.assessment_attempts;
create policy "attempts: insert own" on public.assessment_attempts
  for insert with check (user_id = auth.uid());

drop policy if exists "attempts: update own in-progress or admin" on public.assessment_attempts;
create policy "attempts: update own in-progress or admin" on public.assessment_attempts
  for update using ((user_id = auth.uid() and status = 'in_progress') or public.is_admin());

drop policy if exists "attempts: admin delete" on public.assessment_attempts;
create policy "attempts: admin delete" on public.assessment_attempts
  for delete using (public.is_admin());

-- assessment_logs (append-only for trainees)
drop policy if exists "logs: read own or admin" on public.assessment_logs;
create policy "logs: read own or admin" on public.assessment_logs
  for select using (user_id = auth.uid() or public.is_admin());

drop policy if exists "logs: insert own" on public.assessment_logs;
create policy "logs: insert own" on public.assessment_logs
  for insert with check (user_id = auth.uid());

drop policy if exists "logs: admin delete" on public.assessment_logs;
create policy "logs: admin delete" on public.assessment_logs
  for delete using (public.is_admin());

-- trainee_progress
drop policy if exists "progress: own or admin" on public.trainee_progress;
create policy "progress: own or admin" on public.trainee_progress
  for all using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());

-- ════════════════════════════════════════════════════════════════════════════
-- Admin RPCs
-- ════════════════════════════════════════════════════════════════════════════

-- Reset a trainee's progress (lab state + attempts + logs).
create or replace function public.admin_reset_progress(target uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  delete from public.assessment_logs where user_id = target;
  delete from public.assessment_attempts where user_id = target;
  delete from public.trainee_progress where user_id = target;
end;
$$;

-- Permanently delete an account (auth user + cascaded rows).
create or replace function public.admin_delete_user(target uuid)
returns void language plpgsql security definer set search_path = public, auth as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  if target = auth.uid() then raise exception 'cannot delete yourself'; end if;
  delete from auth.users where id = target;
end;
$$;

revoke all on function public.admin_reset_progress(uuid) from public, anon;
revoke all on function public.admin_delete_user(uuid) from public, anon;
grant execute on function public.admin_reset_progress(uuid) to authenticated;
grant execute on function public.admin_delete_user(uuid) to authenticated;

-- Realtime for live PEC monitoring
do $$
begin
  begin
    alter publication supabase_realtime add table public.assessment_logs;
  exception when others then null;
  end;
  begin
    alter publication supabase_realtime add table public.assessment_attempts;
  exception when others then null;
  end;
end $$;

-- ════════════════════════════════════════════════════════════════════════════
-- Bootstrap the first admin (run manually, replacing the e-mail):
--   update public.profiles set role = 'admin' where email = 'assessor@example.com';
-- ════════════════════════════════════════════════════════════════════════════
