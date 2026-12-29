"use client";
import { getSupabase } from "./client";
import { BackendError, type Backend, type ScenarioInput, type Session } from "./types";
import {
  composeFullName,
  DEFAULT_SETTINGS,
  type AdminScenario,
  type AppSettings,
  type AssessmentAttempt,
  type AssessmentLog,
  type Profile,
} from "@/lib/types";

function fail(err: { message: string; code?: string; status?: number } | null | undefined): never {
  const msg = err?.message ?? "Unknown error";
  let code = err?.code ?? "error";
  if (/email not confirmed/i.test(msg)) code = "email_not_confirmed";
  if (/invalid login credentials/i.test(msg)) code = "invalid_credentials";
  if (/locked|too many/i.test(msg)) code = "otp_locked";
  else if (/expired|invalid.*(otp|token|code)/i.test(msg)) code = "otp_invalid";
  throw new BackendError(msg, code);
}

export function createSupabaseBackend(): Backend {
  const sb = getSupabase();
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const publishableKey = (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)!;

  /** Calls our hardened Edge Function (`auth-otp-proxy`) which enforces server-side cooldowns & 5-try OTP lockouts. */
  async function callOtpProxy(payload: Record<string, unknown>, includeJwt = false) {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      apikey: publishableKey,
    };
    if (includeJwt) {
      const { data } = await sb.auth.getSession();
      if (data.session?.access_token) {
        headers.Authorization = `Bearer ${data.session.access_token}`;
      }
    }
    const resp = await fetch(`${supabaseUrl}/functions/v1/auth-otp-proxy`, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
    });
    const json = (await resp.json().catch(() => ({}))) as {
      ok?: boolean;
      error?: string;
      code?: string;
      access_token?: string;
      refresh_token?: string;
    };
    if (!resp.ok || json.error) {
      fail({ message: json.error ?? "Verification failed", code: json.code ?? "error", status: resp.status });
    }
    return json;
  }

  return {
    mode: "supabase",

    async getSession() {
      // Cryptographically validate user token with Supabase Auth server (`getUser()`)
      const { data, error } = await sb.auth.getUser();
      if (error || !data.user) return null;
      return { userId: data.user.id, email: data.user.email ?? "" };
    },

    onAuthChange(cb) {
      const { data } = sb.auth.onAuthStateChange((_e, session) => {
        const u = session?.user;
        cb(u ? ({ userId: u.id, email: u.email ?? "" } satisfies Session) : null);
      });
      return () => data.subscription.unsubscribe();
    },

    async signUp(email, password, profile) {
      const origin = typeof window !== "undefined" ? window.location.origin : undefined;
      await callOtpProxy({
        action: "signup",
        email,
        password,
        profile,
        emailRedirectTo: origin ? `${origin}/auth/confirm` : undefined,
      });
    },

    async verifySignupOtp(email, token) {
      const res = await callOtpProxy({ action: "verify_signup", email, token });
      if (res.access_token && res.refresh_token) {
        const { error } = await sb.auth.setSession({
          access_token: res.access_token,
          refresh_token: res.refresh_token,
        });
        if (error) fail(error);
      }
    },

    async resendSignupOtp(email) {
      await callOtpProxy({ action: "resend_signup", email });
    },

    async signIn(email, password) {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) fail(error);
    },

    async signOut() {
      await sb.auth.signOut();
    },

    async sendRecoveryOtp(email) {
      const origin = typeof window !== "undefined" ? window.location.origin : undefined;
      await callOtpProxy({
        action: "send_recovery",
        email,
        redirectTo: origin ? `${origin}/auth/confirm?next=/forgot-password%3Fverified%3D1` : undefined,
      });
    },

    async verifyRecoveryOtp(email, token) {
      const res = await callOtpProxy({ action: "verify_recovery", email, token });
      if (res.access_token && res.refresh_token) {
        const { error } = await sb.auth.setSession({
          access_token: res.access_token,
          refresh_token: res.refresh_token,
        });
        if (error) fail(error);
      }
    },

    async sendReauthOtp() {
      await callOtpProxy({ action: "send_reauth" }, true);
    },

    async checkReauthOtp(token) {
      // Strict 6-digit numeric format check; cryptographic nonce + brute-force check runs atomically in update_password_reauth
      return /^\d{6}$/.test(token.trim());
    },

    async updatePassword(newPassword, nonce) {
      if (nonce !== undefined) {
        await callOtpProxy({ action: "update_password_reauth", password: newPassword, nonce }, true);
        return;
      }
      const { error } = await sb.auth.updateUser({ password: newPassword });
      if (error) fail(error);
    },

    async getProfile(userId) {
      const { data, error } = await sb.from("profiles").select("*").eq("id", userId).maybeSingle();
      if (error) fail(error);
      return (data as Profile) ?? null;
    },

    async saveOwnProfile(userId, email, input) {
      const row = {
        id: userId,
        email,
        ...input,
        full_name: composeFullName(input),
      };
      const { data, error } = await sb.from("profiles").upsert(row, { onConflict: "id" }).select("*").single();
      if (error) fail(error);
      return data as Profile;
    },

    async listProfiles() {
      const { data, error } = await sb.from("profiles").select("*").order("created_at", { ascending: false });
      if (error) fail(error);
      return (data ?? []) as Profile[];
    },

    async adminUpdateProfile(id, patch) {
      const p = { ...patch };
      if (p.last_name !== undefined || p.first_name !== undefined) {
        p.full_name = composeFullName({
          last_name: p.last_name ?? "",
          first_name: p.first_name ?? "",
          middle_initial: p.middle_initial ?? null,
        });
      }
      delete (p as Partial<Profile>).id;
      const { error } = await sb.from("profiles").update(p).eq("id", id);
      if (error) fail(error);
    },

    async adminDeleteUser(id) {
      const { data: sess } = await sb.auth.getSession();
      if (!sess.session?.access_token) fail({ message: "Not signed in", code: "unauthenticated" });
      const resp = await fetch(`${supabaseUrl}/functions/v1/admin-manage-user`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: publishableKey,
          Authorization: `Bearer ${sess.session.access_token}`,
        },
        body: JSON.stringify({ targetId: id }),
      });
      const json = (await resp.json().catch(() => ({}))) as { error?: string };
      if (!resp.ok || json.error) fail({ message: json.error ?? "Delete failed", code: "forbidden" });
    },

    async adminResetProgress(id) {
      const { error } = await sb.rpc("admin_reset_progress", { target: id });
      if (error) fail(error);
    },

    async getSettings() {
      const { data, error } = await sb.from("app_settings").select("*").eq("id", 1).maybeSingle();
      if (error) fail(error);
      if (!data) return DEFAULT_SETTINGS;
      return {
        global_mode: data.global_mode,
        timers: { ...DEFAULT_SETTINGS.timers, ...data.timers },
        passing: { ...DEFAULT_SETTINGS.passing, ...data.passing },
        locked: { ...DEFAULT_SETTINGS.locked, ...data.locked },
        updated_at: data.updated_at,
      } as AppSettings;
    },

    async saveSettings(s) {
      const { error } = await sb
        .from("app_settings")
        .upsert({ id: 1, global_mode: s.global_mode, timers: s.timers, passing: s.passing, locked: s.locked });
      if (error) fail(error);
    },

    async listScenarios() {
      const { data, error } = await sb.from("admin_scenarios").select("*").order("coc").order("sort_order");
      if (error) fail(error);
      return (data ?? []) as AdminScenario[];
    },

    async upsertScenario(s: ScenarioInput) {
      const { data, error } = await sb.from("admin_scenarios").upsert(s, { onConflict: "key" }).select("*").single();
      if (error) fail(error);
      return data as AdminScenario;
    },

    async deleteScenario(id) {
      const { error } = await sb.from("admin_scenarios").delete().eq("id", id);
      if (error) fail(error);
    },

    async startAttempt(userId, coc, mode) {
      const { data, error } = await sb
        .from("assessment_attempts")
        .insert({ user_id: userId, coc, mode })
        .select("*")
        .single();
      if (error) fail(error);
      return data as AssessmentAttempt;
    },

    async finishAttempt(id, patch) {
      const { error } = await sb.from("assessment_attempts").update(patch).eq("id", id);
      if (error) fail(error);
    },

    async logStep(log) {
      const { error } = await sb.from("assessment_logs").insert(log);
      if (error) fail(error);
    },

    async listAttempts(filter = {}) {
      let q = sb.from("assessment_attempts").select("*").order("started_at", { ascending: false }).limit(1000);
      if (filter.userId) q = q.eq("user_id", filter.userId);
      if (filter.coc) q = q.eq("coc", filter.coc);
      const { data, error } = await q;
      if (error) fail(error);
      return (data ?? []) as AssessmentAttempt[];
    },

    async listLogs(filter = {}) {
      let q = sb.from("assessment_logs").select("*").order("created_at", { ascending: false }).limit(2000);
      if (filter.userId) q = q.eq("user_id", filter.userId);
      if (filter.attemptId) q = q.eq("attempt_id", filter.attemptId);
      if (filter.coc) q = q.eq("coc", filter.coc);
      const { data, error } = await q;
      if (error) fail(error);
      return (data ?? []) as AssessmentLog[];
    },

    subscribeLogs(cb) {
      const ch = sb
        .channel("pec-live")
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "assessment_logs" }, (payload) =>
          cb(payload.new as AssessmentLog),
        )
        .subscribe();
      return () => {
        sb.removeChannel(ch);
      };
    },

    async loadProgress(userId) {
      const { data, error } = await sb.from("trainee_progress").select("lab_state, updated_at").eq("user_id", userId).maybeSingle();
      if (error) fail(error);
      return data ?? null;
    },

    async saveProgress(userId, labState) {
      const { error } = await sb
        .from("trainee_progress")
        .upsert({ user_id: userId, lab_state: labState, updated_at: new Date().toISOString() });
      if (error) fail(error);
    },
  };
}
