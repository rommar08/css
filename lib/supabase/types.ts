// Backend contract implemented by Supabase (production) and a local Demo adapter.
import type {
  AdminScenario,
  AppSettings,
  AssessmentAttempt,
  AssessmentLog,
  AssessmentMode,
  CocId,
  Profile,
  ProfileInput,
} from "@/lib/types";

export interface Session {
  userId: string;
  email: string;
}

export class BackendError extends Error {
  code: string;
  constructor(message: string, code = "error") {
    super(message);
    this.code = code;
  }
}

export type ScenarioInput = Omit<AdminScenario, "id" | "updated_at"> & { id?: string };

export interface Backend {
  mode: "supabase" | "demo";

  // ── Auth ──
  getSession(): Promise<Session | null>;
  onAuthChange(cb: (s: Session | null) => void): () => void;
  /** Registers + sends a 6-digit e-mail verification code. */
  signUp(email: string, password: string, profile: ProfileInput): Promise<void>;
  verifySignupOtp(email: string, token: string): Promise<void>;
  resendSignupOtp(email: string): Promise<void>;
  /** Throws BackendError code "email_not_confirmed" when unverified. */
  signIn(email: string, password: string): Promise<void>;
  signOut(): Promise<void>;
  /** Forgot password: send 6-digit recovery code. */
  sendRecoveryOtp(email: string): Promise<void>;
  /** Verifies recovery code and establishes a recovery session. */
  verifyRecoveryOtp(email: string, token: string): Promise<void>;
  /** Logged-in change password: send 6-digit re-authentication code. */
  sendReauthOtp(): Promise<void>;
  /** Validates the re-auth code where the provider supports pre-validation (demo). */
  checkReauthOtp(token: string): Promise<boolean>;
  /** Sets a new password. `nonce` = re-auth code for logged-in changes. */
  updatePassword(newPassword: string, nonce?: string): Promise<void>;

  // ── Profiles ──
  getProfile(userId: string): Promise<Profile | null>;
  saveOwnProfile(userId: string, email: string, input: ProfileInput): Promise<Profile>;

  // ── Admin ──
  listProfiles(): Promise<Profile[]>;
  adminUpdateProfile(id: string, patch: Partial<Profile>): Promise<void>;
  adminDeleteUser(id: string): Promise<void>;
  adminResetProgress(id: string): Promise<void>;

  // ── Settings & CMS ──
  getSettings(): Promise<AppSettings>;
  saveSettings(s: AppSettings): Promise<void>;
  listScenarios(): Promise<AdminScenario[]>;
  upsertScenario(s: ScenarioInput): Promise<AdminScenario>;
  deleteScenario(id: string): Promise<void>;

  // ── Assessment / PEC ──
  startAttempt(userId: string, coc: CocId, mode: AssessmentMode): Promise<AssessmentAttempt>;
  finishAttempt(id: string, patch: Partial<AssessmentAttempt>): Promise<void>;
  logStep(log: Omit<AssessmentLog, "id" | "created_at">): Promise<void>;
  listAttempts(filter?: { userId?: string; coc?: CocId }): Promise<AssessmentAttempt[]>;
  listLogs(filter?: { userId?: string; attemptId?: string; coc?: CocId }): Promise<AssessmentLog[]>;
  /** Realtime stream of new logs (admin live monitor). */
  subscribeLogs(cb: (log: AssessmentLog) => void): () => void;

  // ── Persistent lab state ──
  loadProgress(userId: string): Promise<{ lab_state: unknown; updated_at: string } | null>;
  saveProgress(userId: string, labState: unknown): Promise<void>;
}
