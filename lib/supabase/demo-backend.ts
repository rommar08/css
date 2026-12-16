"use client";
// ════════════════════════════════════════════════════════════════════════════
// Local Demo Mode backend — used automatically when Supabase env vars are not
// set. Persists to localStorage and surfaces e-mail OTP codes on screen via a
// `css-demo-otp` window event so every flow can be exercised offline.
//   Demo admin:   admin@demo.local / Admin@123
// ════════════════════════════════════════════════════════════════════════════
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

interface DemoUser {
  id: string;
  email: string;
  password: string;
  verified: boolean;
  meta: Record<string, unknown>;
}
interface DemoOtp {
  email: string;
  purpose: "signup" | "recovery" | "reauth";
  code: string;
  expires: number;
}
interface DemoDb {
  users: DemoUser[];
  profiles: Profile[];
  settings: AppSettings;
  scenarios: AdminScenario[];
  attempts: AssessmentAttempt[];
  logs: AssessmentLog[];
  progress: Record<string, { lab_state: unknown; updated_at: string }>;
  otps: DemoOtp[];
  session: Session | null;
}

const KEY = "css-nc2-demo-db";
const uid = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : "id-" + Math.random().toString(36).slice(2) + Date.now().toString(36);

function seed(): DemoDb {
  const adminId = uid();
  const t1 = uid();
  const t2 = uid();
  const now = new Date();
  const iso = (minsAgo: number) => new Date(now.getTime() - minsAgo * 60000).toISOString();
  const mkProfile = (id: string, email: string, last: string, first: string, mi: string | null, age: number, lvl: Profile["knowledge_level"], extra: Partial<Profile> = {}): Profile => ({
    id,
    email,
    last_name: last,
    first_name: first,
    middle_initial: mi,
    full_name: composeFullName({ last_name: last, first_name: first, middle_initial: mi }),
    age,
    knowledge_level: lvl,
    institution: null,
    trainee_status: null,
    target_assessment_date: null,
    role: "trainee",
    account_status: "active",
    assessment_mode_override: null,
    created_at: iso(60 * 24 * 5),
    updated_at: iso(60),
    ...extra,
  });
  const a1: AssessmentAttempt = { id: uid(), user_id: t1, coc: 2, mode: "official", status: "completed", score: 84.6, passed: true, started_at: iso(180), completed_at: iso(146), duration_seconds: 34 * 60 };
  const a2: AssessmentAttempt = { id: uid(), user_id: t2, coc: 4, mode: "practice", status: "completed", score: 60, passed: false, started_at: iso(90), completed_at: iso(66), duration_seconds: 24 * 60 };
  const log = (a: AssessmentAttempt, key: string, label: string, passed: boolean, mins: number): AssessmentLog => ({
    id: uid(),
    attempt_id: a.id,
    user_id: a.user_id,
    coc: a.coc,
    mode: a.mode,
    step_key: key,
    step_label: label,
    passed,
    points: passed ? 1 : 0,
    details: null,
    created_at: iso(mins),
  });
  return {
    users: [
      { id: adminId, email: "admin@demo.local", password: "Admin@123", verified: true, meta: {} },
      { id: t1, email: "juan@demo.local", password: "Trainee@123", verified: true, meta: {} },
      { id: t2, email: "maria@demo.local", password: "Trainee@123", verified: true, meta: {} },
    ],
    profiles: [
      mkProfile(adminId, "admin@demo.local", "Assessor", "Lead", null, 38, "TESDA NC II Trainee", { role: "admin", institution: "TESDA Demo Assessment Center" }),
      mkProfile(t1, "juan@demo.local", "Dela Cruz", "Juan", "P", 19, "SHS TVL-CSS Student", { institution: "Rizal National High School", trainee_status: "Grade 12 – ICT B", target_assessment_date: "2027-01-20" }),
      mkProfile(t2, "maria@demo.local", "Santos", "Maria", "L", 24, "Beginner / No Prior Experience", { institution: "Provincial Training Center", trainee_status: "Batch 2026-04" }),
    ],
    settings: DEFAULT_SETTINGS,
    scenarios: [],
    attempts: [a1, a2],
    logs: [
      log(a1, "coc2.cable.straight", "Terminate straight-through cable (T568B)", true, 175),
      log(a1, "coc2.test.lan", "LAN tester: all 8 LEDs pass in sequence", true, 170),
      log(a1, "coc2.router.wireless", "Configure SSID, WPA2-PSK and channel", true, 160),
      log(a1, "coc2.router.mac", "Configure MAC address filtering", false, 155),
      log(a2, "coc4.fault.apipa", "Diagnose & fix APIPA (169.254.x.x) address", true, 85),
      log(a2, "coc4.fault.dns", "Diagnose & fix DNS / domain name resolution", false, 75),
    ],
    progress: {},
    otps: [],
    session: null,
  };
}

function load(): DemoDb {
  if (typeof window === "undefined") return seed();
  const raw = localStorage.getItem(KEY);
  if (!raw) {
    const db = seed();
    localStorage.setItem(KEY, JSON.stringify(db));
    return db;
  }
  try {
    return JSON.parse(raw) as DemoDb;
  } catch {
    return seed();
  }
}

export function createDemoBackend(): Backend {
  let db = load();
  const listeners = new Set<(s: Session | null) => void>();
  const logListeners = new Set<(l: AssessmentLog) => void>();
  const save = () => localStorage.setItem(KEY, JSON.stringify(db));
  const refresh = () => {
    db = load();
  };
  const setSession = (s: Session | null) => {
    db.session = s;
    save();
    listeners.forEach((l) => l(s));
  };
  const issueOtp = (email: string, purpose: DemoOtp["purpose"]) => {
    const code = String(Math.floor(100000 + Math.random() * 900000));
    db.otps = db.otps.filter((o) => !(o.email === email && o.purpose === purpose));
    db.otps.push({ email, purpose, code, expires: Date.now() + 10 * 60 * 1000 });
    save();
    window.dispatchEvent(new CustomEvent("css-demo-otp", { detail: { email, purpose, code } }));
  };
  const consumeOtp = (email: string, purpose: DemoOtp["purpose"], token: string, consume = true) => {
    const o = db.otps.find((x) => x.email === email && x.purpose === purpose);
    if (!o || o.code !== token.trim() || o.expires < Date.now())
      throw new BackendError("Token has expired or is invalid", "otp_invalid");
    if (consume) {
      db.otps = db.otps.filter((x) => x !== o);
      save();
    }
  };
  const me = () => {
    refresh();
    if (!db.session) throw new BackendError("Not signed in", "unauthenticated");
    return db.session;
  };
  const isAdmin = () => {
    const s = me();
    return db.profiles.find((p) => p.id === s.userId)?.role === "admin";
  };
  const requireAdmin = () => {
    if (!isAdmin()) throw new BackendError("forbidden", "forbidden");
  };
  const delay = <T,>(v: T) => new Promise<T>((r) => setTimeout(() => r(v), 150));

  return {
    mode: "demo",

    async getSession() {
      refresh();
      return delay(db.session);
    },
    onAuthChange(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },

    async signUp(email, password, profile) {
      refresh();
      email = email.trim().toLowerCase();
      const existing = db.users.find((u) => u.email === email);
      if (existing?.verified) throw new BackendError("User already registered", "user_exists");
      const id = existing?.id ?? uid();
      db.users = db.users.filter((u) => u.email !== email);
      db.users.push({ id, email, password, verified: false, meta: { ...profile } });
      db.profiles = db.profiles.filter((p) => p.id !== id);
      db.profiles.push({
        id,
        email,
        ...profile,
        full_name: composeFullName(profile),
        role: "trainee",
        account_status: "active",
        assessment_mode_override: null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });
      save();
      issueOtp(email, "signup");
      await delay(null);
    },
    async verifySignupOtp(email, token) {
      refresh();
      email = email.trim().toLowerCase();
      consumeOtp(email, "signup", token);
      const u = db.users.find((x) => x.email === email);
      if (!u) throw new BackendError("User not found", "not_found");
      u.verified = true;
      save();
      setSession({ userId: u.id, email: u.email });
    },
    async resendSignupOtp(email) {
      refresh();
      issueOtp(email.trim().toLowerCase(), "signup");
    },
    async signIn(email, password) {
      refresh();
      email = email.trim().toLowerCase();
      const u = db.users.find((x) => x.email === email && x.password === password);
      await delay(null);
      if (!u) throw new BackendError("Invalid login credentials", "invalid_credentials");
      if (!u.verified) throw new BackendError("Email not confirmed", "email_not_confirmed");
      setSession({ userId: u.id, email: u.email });
    },
    async signOut() {
      setSession(null);
    },
    async sendRecoveryOtp(email) {
      refresh();
      email = email.trim().toLowerCase();
      await delay(null);
      // Do not leak whether the account exists — but only issue codes for real users.
      if (db.users.some((u) => u.email === email)) issueOtp(email, "recovery");
    },
    async verifyRecoveryOtp(email, token) {
      refresh();
      email = email.trim().toLowerCase();
      consumeOtp(email, "recovery", token);
      const u = db.users.find((x) => x.email === email)!;
      setSession({ userId: u.id, email: u.email });
    },
    async sendReauthOtp() {
      const s = me();
      issueOtp(s.email, "reauth");
    },
    async checkReauthOtp(token) {
      const s = me();
      try {
        consumeOtp(s.email, "reauth", token, false);
        return true;
      } catch {
        return false;
      }
    },
    async updatePassword(newPassword, nonce) {
      const s = me();
      if (nonce !== undefined) consumeOtp(s.email, "reauth", nonce);
      const u = db.users.find((x) => x.id === s.userId)!;
      u.password = newPassword;
      save();
      await delay(null);
    },

    async getProfile(userId) {
      refresh();
      return delay(db.profiles.find((p) => p.id === userId) ?? null);
    },
    async saveOwnProfile(userId, email, input) {
      refresh();
      const prev = db.profiles.find((p) => p.id === userId);
      const p: Profile = {
        role: "trainee",
        account_status: "active",
        assessment_mode_override: null,
        created_at: new Date().toISOString(),
        ...prev,
        id: userId,
        email,
        ...input,
        full_name: composeFullName(input),
        updated_at: new Date().toISOString(),
      };
      db.profiles = db.profiles.filter((x) => x.id !== userId).concat(p);
      save();
      return delay(p);
    },

    async listProfiles() {
      requireAdmin();
      return delay([...db.profiles].sort((a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? "")));
    },
    async adminUpdateProfile(id, patch) {
      requireAdmin();
      db.profiles = db.profiles.map((p) => {
        if (p.id !== id) return p;
        const n = { ...p, ...patch, updated_at: new Date().toISOString() };
        n.full_name = composeFullName(n);
        return n;
      });
      save();
    },
    async adminDeleteUser(id) {
      requireAdmin();
      if (id === db.session?.userId) throw new BackendError("cannot delete yourself", "forbidden");
      db.users = db.users.filter((u) => u.id !== id);
      db.profiles = db.profiles.filter((p) => p.id !== id);
      db.attempts = db.attempts.filter((a) => a.user_id !== id);
      db.logs = db.logs.filter((l) => l.user_id !== id);
      delete db.progress[id];
      save();
    },
    async adminResetProgress(id) {
      requireAdmin();
      db.attempts = db.attempts.filter((a) => a.user_id !== id);
      db.logs = db.logs.filter((l) => l.user_id !== id);
      delete db.progress[id];
      save();
    },

    async getSettings() {
      refresh();
      return delay({ ...DEFAULT_SETTINGS, ...db.settings });
    },
    async saveSettings(s) {
      requireAdmin();
      db.settings = { ...s, updated_at: new Date().toISOString() };
      save();
    },
    async listScenarios() {
      refresh();
      return delay([...db.scenarios].sort((a, b) => a.coc - b.coc || a.sort_order - b.sort_order));
    },
    async upsertScenario(s: ScenarioInput) {
      requireAdmin();
      const existing = db.scenarios.find((x) => x.id === s.id || x.key === s.key);
      const row: AdminScenario = { ...(existing ?? {}), ...s, id: existing?.id ?? s.id ?? uid(), updated_at: new Date().toISOString() } as AdminScenario;
      db.scenarios = db.scenarios.filter((x) => x.id !== row.id).concat(row);
      save();
      return row;
    },
    async deleteScenario(id) {
      requireAdmin();
      db.scenarios = db.scenarios.filter((x) => x.id !== id);
      save();
    },

    async startAttempt(userId, coc, mode) {
      refresh();
      const a: AssessmentAttempt = { id: uid(), user_id: userId, coc, mode, status: "in_progress", score: null, passed: null, started_at: new Date().toISOString(), completed_at: null, duration_seconds: null };
      db.attempts.push(a);
      save();
      return a;
    },
    async finishAttempt(id, patch) {
      refresh();
      db.attempts = db.attempts.map((a) => (a.id === id ? { ...a, ...patch } : a));
      save();
    },
    async logStep(log) {
      refresh();
      const row: AssessmentLog = { ...log, id: uid(), created_at: new Date().toISOString() };
      db.logs.push(row);
      save();
      logListeners.forEach((l) => l(row));
      window.dispatchEvent(new CustomEvent("css-demo-log", { detail: row }));
    },
    async listAttempts(filter = {}) {
      refresh();
      const s = me();
      const admin = isAdmin();
      return delay(
        db.attempts
          .filter((a) => (admin || a.user_id === s.userId) && (!filter.userId || a.user_id === filter.userId) && (!filter.coc || a.coc === filter.coc))
          .sort((a, b) => b.started_at.localeCompare(a.started_at)),
      );
    },
    async listLogs(filter = {}) {
      refresh();
      const s = me();
      const admin = isAdmin();
      return delay(
        db.logs
          .filter(
            (l) =>
              (admin || l.user_id === s.userId) &&
              (!filter.userId || l.user_id === filter.userId) &&
              (!filter.attemptId || l.attempt_id === filter.attemptId) &&
              (!filter.coc || l.coc === filter.coc),
          )
          .sort((a, b) => b.created_at.localeCompare(a.created_at)),
      );
    },
    subscribeLogs(cb) {
      logListeners.add(cb);
      const onStorage = (e: StorageEvent) => {
        if (e.key !== KEY || !e.newValue) return;
        const next = JSON.parse(e.newValue) as DemoDb;
        const known = new Set(db.logs.map((l) => l.id));
        next.logs.filter((l) => !known.has(l.id)).forEach(cb);
        db = next;
      };
      window.addEventListener("storage", onStorage);
      return () => {
        logListeners.delete(cb);
        window.removeEventListener("storage", onStorage);
      };
    },

    async loadProgress(userId) {
      refresh();
      return db.progress[userId] ?? null;
    },
    async saveProgress(userId, labState) {
      refresh();
      db.progress[userId] = { lab_state: labState, updated_at: new Date().toISOString() };
      save();
    },
  };
}
