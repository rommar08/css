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
  if (/expired|invalid.*(otp|token)/i.test(msg)) code = "otp_invalid";
  throw new BackendError(msg, code);
}

export function createSupabaseBackend(): Backend {
  const sb = getSupabase();

  return {
    mode: "supabase",

    async getSession() {
      const { data } = await sb.auth.getSession();
      const u = data.session?.user;
      return u ? { userId: u.id, email: u.email ?? "" } : null;
    },

    onAuthChange(cb) {
      const { data } = sb.auth.onAuthStateChange((_e, session) => {
        const u = session?.user;
        cb(u ? ({ userId: u.id, email: u.email ?? "" } satisfies Session) : null);
      });
      return () => data.subscription.unsubscribe();
    },

    async signUp(email, password, profile) {
      const { error } = await sb.auth.signUp({
        email,
        password,
        options: {
          data: {
            ...profile,
            full_name: composeFullName(profile),
            age: String(profile.age),
          },
        },
      });
      if (error) fail(error);
    },

    async verifySignupOtp(email, token) {
      const { error } = await sb.auth.verifyOtp({ email, token, type: "email" });
      if (error) fail(error);
    },

    async resendSignupOtp(email) {
      const { error } = await sb.auth.resend({ type: "signup", email });
      if (error) fail(error);
    },

    async signIn(email, password) {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) fail(error);
    },

    async signOut() {
      await sb.auth.signOut();
    },

    async sendRecoveryOtp(email) {
      const { error } = await sb.auth.resetPasswordForEmail(email);
      if (error) fail(error);
    },

    async verifyRecoveryOtp(email, token) {
      const { error } = await sb.auth.verifyOtp({ email, token, type: "recovery" });
      if (error) fail(error);
    },

    async sendReauthOtp() {
      const { error } = await sb.auth.reauthenticate();
      if (error) fail(error);
    },

    async checkReauthOtp(token) {
      // Supabase validates the re-auth nonce atomically inside updateUser().
      return /^\d{6}$/.test(token);
    },

    async updatePassword(newPassword, nonce) {
      const { error } = await sb.auth.updateUser(nonce ? { password: newPassword, nonce } : { password: newPassword });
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
      const { error } = await sb.rpc("admin_delete_user", { target: id });
      if (error) fail(error);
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
