// Shared domain types for the TESDA CSS NC II Trainer.

export type Role = "trainee" | "admin";
export type AccountStatus = "pending" | "active" | "suspended";
export type AssessmentMode = "practice" | "official";
export type CocId = 1 | 2 | 3 | 4;

export const KNOWLEDGE_LEVELS = [
  "Beginner / No Prior Experience",
  "SHS TVL-CSS Student",
  "College IT/CS Student",
  "TESDA NC II Trainee",
  "Assessment Retaker / Refresher",
] as const;
export type KnowledgeLevel = (typeof KNOWLEDGE_LEVELS)[number];

export interface Profile {
  id: string;
  email: string | null;
  last_name: string;
  first_name: string;
  middle_initial: string | null;
  full_name: string; // "LAST, First M." — NOT NULL
  age: number; // NOT NULL, 15–80
  knowledge_level: KnowledgeLevel; // NOT NULL
  institution: string | null;
  trainee_status: string | null;
  target_assessment_date: string | null; // ISO date (YYYY-MM-DD)
  role: Role;
  account_status: AccountStatus;
  assessment_mode_override: AssessmentMode | null; // per-trainee override of global mode
  created_at?: string;
  updated_at?: string;
}

/** Fields the trainee supplies on sign-up / onboarding. */
export interface ProfileInput {
  last_name: string;
  first_name: string;
  middle_initial: string | null;
  age: number;
  knowledge_level: KnowledgeLevel;
  institution: string | null;
  trainee_status: string | null;
  target_assessment_date: string | null;
}

export function composeFullName(p: Pick<ProfileInput, "last_name" | "first_name" | "middle_initial">) {
  const mi = p.middle_initial?.trim() ? ` ${p.middle_initial.trim().replace(/\.$/, "")}.` : "";
  return `${p.last_name.trim().toUpperCase()}, ${p.first_name.trim()}${mi}`;
}

export function isProfileComplete(p: Partial<Profile> | null | undefined): boolean {
  return !!p && !!p.full_name?.trim() && typeof p.age === "number" && p.age >= 15 && p.age <= 80 && !!p.knowledge_level;
}

export type HintLevel = "detailed" | "concise";
export function hintLevelFor(level: KnowledgeLevel | null | undefined): HintLevel {
  if (!level) return "detailed";
  return level === "TESDA NC II Trainee" || level === "Assessment Retaker / Refresher" ? "concise" : "detailed";
}

// ─── Admin-controlled global settings ─────────────────────────────────────────
export interface AppSettings {
  global_mode: AssessmentMode;
  timers: Record<`coc${CocId}`, number>; // minutes
  passing: Record<`coc${CocId}`, number>; // percent
  locked: Record<`coc${CocId}`, boolean>;
  updated_at?: string;
}

export const DEFAULT_SETTINGS: AppSettings = {
  global_mode: "practice",
  timers: { coc1: 45, coc2: 40, coc3: 60, coc4: 30 },
  passing: { coc1: 80, coc2: 80, coc3: 80, coc4: 80 },
  locked: { coc1: false, coc2: false, coc3: false, coc4: false },
};

// ─── CMS scenarios ───────────────────────────────────────────────────────────
export type ScenarioKind = "checklist_step" | "target_config" | "fault";

export interface AdminScenario {
  id: string;
  coc: CocId;
  kind: ScenarioKind;
  key: string; // stable machine key, e.g. "coc1.ohs.wrist_strap" or "fault.apipa"
  title: string;
  description: string | null;
  config: Record<string, unknown>; // kind-specific payload
  enabled: boolean;
  sort_order: number;
  updated_at?: string;
}

// ─── Assessment logs (Performance Evaluation Checklist) ──────────────────────
export interface AssessmentAttempt {
  id: string;
  user_id: string;
  coc: CocId;
  mode: AssessmentMode;
  status: "in_progress" | "completed" | "abandoned" | "timed_out";
  score: number | null; // percent
  passed: boolean | null;
  started_at: string;
  completed_at: string | null;
  duration_seconds: number | null;
}

export interface AssessmentLog {
  id: string;
  attempt_id: string | null;
  user_id: string;
  coc: CocId;
  mode: AssessmentMode;
  step_key: string;
  step_label: string;
  passed: boolean;
  points: number;
  details: Record<string, unknown> | null;
  created_at: string;
}
