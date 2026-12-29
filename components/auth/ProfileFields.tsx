"use client";
import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { FieldError, Input, Label, Select, cx } from "@/components/ui";
import { KNOWLEDGE_LEVELS, type KnowledgeLevel, type Profile, type ProfileInput } from "@/lib/types";

export interface ProfileDraft {
  last_name: string;
  first_name: string;
  middle_initial: string;
  age: string;
  knowledge_level: KnowledgeLevel | "";
  institution: string;
  trainee_status: string;
  target_assessment_date: string;
}

export const TRAINEE_STATUS_OPTIONS = ["Enrolled – Regular", "Scholar (TWSP / STEP)", "Grade 11", "Grade 12", "Working Student", "Retaker", "Walk-in Candidate"];

export function emptyDraft(p?: Partial<Profile> | null): ProfileDraft {
  return {
    last_name: p?.last_name ?? "",
    first_name: p?.first_name ?? "",
    middle_initial: p?.middle_initial ?? "",
    age: p?.age ? String(p.age) : "",
    knowledge_level: (p?.knowledge_level as KnowledgeLevel) ?? "",
    institution: p?.institution ?? "",
    trainee_status: p?.trainee_status ?? "",
    target_assessment_date: p?.target_assessment_date ?? "",
  };
}

export type ProfileErrors = Partial<Record<keyof ProfileDraft, string>>;

export function validateProfile(d: ProfileDraft): ProfileErrors {
  const e: ProfileErrors = {};
  if (!d.last_name.trim()) e.last_name = "Last name is required.";
  else if (!/^[\p{L} .'-]{1,60}$/u.test(d.last_name.trim())) e.last_name = "Use letters only.";
  if (!d.first_name.trim()) e.first_name = "First name is required.";
  else if (!/^[\p{L} .'-]{1,60}$/u.test(d.first_name.trim())) e.first_name = "Use letters only.";
  if (d.middle_initial && !/^[\p{L}]\.?$/u.test(d.middle_initial.trim())) e.middle_initial = "One letter.";
  if (!d.age.trim()) e.age = "Age is required.";
  else if (!/^\d+$/.test(d.age) || Number(d.age) < 15 || Number(d.age) > 80) e.age = "Age must be a whole number from 15 to 80.";
  if (!d.knowledge_level) e.knowledge_level = "Select your current level of knowledge.";
  if (d.target_assessment_date && Number.isNaN(Date.parse(d.target_assessment_date))) e.target_assessment_date = "Invalid date.";
  return e;
}

export function toProfileInput(d: ProfileDraft): ProfileInput {
  return {
    last_name: d.last_name.trim(),
    first_name: d.first_name.trim(),
    middle_initial: d.middle_initial.trim() ? d.middle_initial.trim().charAt(0).toUpperCase() : null,
    age: Number(d.age),
    knowledge_level: d.knowledge_level as KnowledgeLevel,
    institution: d.institution.trim() || null,
    trainee_status: d.trainee_status.trim() || null,
    target_assessment_date: d.target_assessment_date || null,
  };
}

/** Trainee profile fields — shared by Register, Onboarding gate, Account Settings and Admin edit. */
export function ProfileFields({ value, onChange, errors = {}, compact }: { value: ProfileDraft; onChange: (d: ProfileDraft) => void; errors?: ProfileErrors; compact?: boolean }) {
  const set = <K extends keyof ProfileDraft>(k: K, v: ProfileDraft[K]) => onChange({ ...value, [k]: v });
  return (
    <div className="space-y-4">
      <fieldset>
        <legend className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted">1 · Full name</legend>
        <div className="grid grid-cols-6 gap-3">
          <div className="col-span-6 sm:col-span-3">
            <Label required htmlFor="pf-last">Last name</Label>
            <Input id="pf-last" autoComplete="family-name" value={value.last_name} invalid={!!errors.last_name} onChange={(e) => set("last_name", e.target.value)} placeholder="Dela Cruz" />
            <FieldError>{errors.last_name}</FieldError>
          </div>
          <div className="col-span-4 sm:col-span-2">
            <Label required htmlFor="pf-first">First name</Label>
            <Input id="pf-first" autoComplete="given-name" value={value.first_name} invalid={!!errors.first_name} onChange={(e) => set("first_name", e.target.value)} placeholder="Juan" />
            <FieldError>{errors.first_name}</FieldError>
          </div>
          <div className="col-span-2 sm:col-span-1">
            <Label htmlFor="pf-mi">M.I.</Label>
            <Input id="pf-mi" maxLength={2} value={value.middle_initial} invalid={!!errors.middle_initial} onChange={(e) => set("middle_initial", e.target.value)} placeholder="P" />
            <FieldError>{errors.middle_initial}</FieldError>
          </div>
        </div>
      </fieldset>

      <div className={cx("grid gap-3", compact ? "sm:grid-cols-2" : "sm:grid-cols-[120px_1fr]")}>
        <div>
          <Label required htmlFor="pf-age">2 · Age</Label>
          <Input id="pf-age" inputMode="numeric" value={value.age} invalid={!!errors.age} onChange={(e) => set("age", e.target.value.replace(/\D/g, "").slice(0, 2))} placeholder="18" mono />
          <FieldError>{errors.age}</FieldError>
        </div>
        <div>
          <Label required htmlFor="pf-level">3 · Current level of knowledge</Label>
          <Select id="pf-level" value={value.knowledge_level} invalid={!!errors.knowledge_level} onChange={(e) => set("knowledge_level", e.target.value as KnowledgeLevel)}>
            <option value="">Select…</option>
            {KNOWLEDGE_LEVELS.map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </Select>
          <FieldError>{errors.knowledge_level}</FieldError>
        </div>
      </div>

      <div className="border-t border-dashed border-line pt-4">
        <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted">Optional — can be updated later in Account Settings</div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Label htmlFor="pf-inst">4 · School / Training Center / Institution</Label>
            <Input id="pf-inst" value={value.institution} onChange={(e) => set("institution", e.target.value)} placeholder="e.g. Provincial Training Center – Batangas" />
          </div>
          <div>
            <Label htmlFor="pf-status">5 · Trainee status / Batch / Section</Label>
            <Input id="pf-status" list="pf-status-list" value={value.trainee_status} onChange={(e) => set("trainee_status", e.target.value)} placeholder="e.g. Batch 2026-04" />
            <datalist id="pf-status-list">
              {TRAINEE_STATUS_OPTIONS.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </div>
          <div>
            <Label htmlFor="pf-date">6 · Target assessment date</Label>
            <Input id="pf-date" type="date" value={value.target_assessment_date} invalid={!!errors.target_assessment_date} onChange={(e) => set("target_assessment_date", e.target.value)} />
            <FieldError>{errors.target_assessment_date}</FieldError>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Password helpers ───────────────────────────────────────────────────────
export function passwordIssues(pw: string): string[] {
  const out: string[] = [];
  if (pw.length < 8) out.push("at least 8 characters");
  if (!/[A-Z]/.test(pw)) out.push("an uppercase letter");
  if (!/[a-z]/.test(pw)) out.push("a lowercase letter");
  if (!/\d/.test(pw)) out.push("a number");
  return out;
}

export function PasswordInput({ id, value, onChange, placeholder, invalid, autoComplete = "new-password" }: { id: string; value: string; onChange: (v: string) => void; placeholder?: string; invalid?: boolean; autoComplete?: string }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input id={id} type={show ? "text" : "password"} value={value} invalid={invalid} autoComplete={autoComplete} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} className="pr-9" />
      <button type="button" onClick={() => setShow((s) => !s)} className="absolute right-2 top-1/2 -translate-y-1/2 text-muted hover:text-ink" aria-label={show ? "Hide password" : "Show password"}>
        {show ? <EyeOff size={15} /> : <Eye size={15} />}
      </button>
    </div>
  );
}

export function PasswordStrength({ pw }: { pw: string }) {
  if (!pw) return null;
  const issues = passwordIssues(pw);
  const score = 4 - issues.length;
  return (
    <div className="mt-1.5">
      <div className="flex gap-1">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className={cx("h-1 flex-1 rounded", i < score ? (score === 4 ? "bg-pass" : score >= 2 ? "bg-warn" : "bg-fault") : "bg-slate-200")} />
        ))}
      </div>
      {issues.length > 0 && <p className="mt-1 text-[11px] text-muted">Needs {issues.join(", ")}.</p>}
    </div>
  );
}
