"use client";
// ════════════════════════════════════════════════════════════════════════════
// Assessment engine: Practice vs Official mode, per-COC timers, step logging
// into the PEC (assessment_logs), scoring against the admin passing threshold.
//
// Usage inside any COC component:
//   const a = useAssessment(1);
//   a.logStep("coc1.asm.cpu", true, { note: "aligned" });
// ════════════════════════════════════════════════════════════════════════════
import { useCallback, useEffect, useMemo, useState } from "react";
import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { useAuth } from "@/components/auth/AuthProvider";
import { backend } from "@/lib/supabase";
import type { AssessmentMode, CocId } from "@/lib/types";

interface ActiveAttempt {
  attemptId: string | null; // null while being created
  userId: string;
  mode: AssessmentMode;
  startedAt: number;
  deadline: number | null; // ms epoch (official mode)
  results: Record<string, { passed: boolean; label: string; at: number }>;
}

interface AssessmentStore {
  active: Partial<Record<CocId, ActiveAttempt>>;
  lastResult: Partial<Record<CocId, { score: number; passed: boolean; at: number; status: string }>>;
  set: (coc: CocId, a: ActiveAttempt | undefined) => void;
  patch: (coc: CocId, fn: (a: ActiveAttempt) => ActiveAttempt) => void;
  setResult: (coc: CocId, r: { score: number; passed: boolean; at: number; status: string }) => void;
}

const useAssessmentStore = create<AssessmentStore>()(
  persist(
    (set) => ({
      active: {},
      lastResult: {},
      set: (coc, a) => set((s) => ({ active: { ...s.active, [coc]: a } })),
      patch: (coc, fn) =>
        set((s) => {
          const cur = s.active[coc];
          return cur ? { active: { ...s.active, [coc]: fn(cur) } } : s;
        }),
      setResult: (coc, r) => set((s) => ({ lastResult: { ...s.lastResult, [coc]: r } })),
    }),
    { name: "css-nc2-assessment", storage: createJSONStorage(() => localStorage) },
  ),
);

export function useAssessment(coc: CocId) {
  const { session, profile, settings, content } = useAuth();
  const store = useAssessmentStore();
  const active = store.active[coc];
  const mine = active && active.userId === session?.userId ? active : undefined;

  const mode: AssessmentMode = profile?.assessment_mode_override ?? settings.global_mode;
  const timeLimitMin = settings.timers[`coc${coc}`];
  const passingPct = settings.passing[`coc${coc}`];
  const locked = settings.locked[`coc${coc}`] && profile?.role !== "admin";

  /** Rubric items for this COC: checklist steps (COC 1–3) or faults (COC 4). */
  const rubric = useMemo(() => {
    const kind = coc === 4 ? "fault" : "checklist_step";
    return content
      .filter((c) => c.coc === coc && c.kind === kind && c.enabled)
      .map((c) => ({
        key: coc === 4 ? `coc4.${c.key}` : c.key,
        label: coc === 4 ? `Diagnose & fix: ${c.title}` : c.title,
        points: Number((c.config as { points?: number }).points ?? 1),
      }));
  }, [content, coc]);

  const start = useCallback(async () => {
    if (!session || locked) return;
    const now = Date.now();
    const a: ActiveAttempt = {
      attemptId: null,
      userId: session.userId,
      mode,
      startedAt: now,
      deadline: mode === "official" ? now + timeLimitMin * 60000 : null,
      results: {},
    };
    store.set(coc, a);
    try {
      const row = await backend().startAttempt(session.userId, coc, mode);
      useAssessmentStore.getState().patch(coc, (x) => ({ ...x, attemptId: row.id }));
    } catch {
      /* offline – keep local attempt */
    }
  }, [session, locked, mode, timeLimitMin, coc, store]);

  const logStep = useCallback(
    async (stepKey: string, passed: boolean, details?: Record<string, unknown>) => {
      if (!session || locked) return;
      let cur = useAssessmentStore.getState().active[coc];
      if (!cur || cur.userId !== session.userId) {
        await start();
        cur = useAssessmentStore.getState().active[coc];
      }
      if (!cur) return;
      if (cur.deadline && Date.now() > cur.deadline) return; // time is up
      const item = rubric.find((r) => r.key === stepKey);
      const label = item?.label ?? (details?.label as string) ?? stepKey;
      // Official mode: first submission of a step is final.
      if (cur.mode === "official" && cur.results[stepKey]) return;
      useAssessmentStore.getState().patch(coc, (x) => ({
        ...x,
        results: { ...x.results, [stepKey]: { passed, label, at: Date.now() } },
      }));
      try {
        await backend().logStep({
          attempt_id: useAssessmentStore.getState().active[coc]?.attemptId ?? null,
          user_id: session.userId,
          coc,
          mode: cur.mode,
          step_key: stepKey,
          step_label: label,
          passed,
          points: passed ? (item?.points ?? 1) : 0,
          details: details ?? null,
        });
      } catch {
        /* swallow – local result still recorded */
      }
    },
    [session, locked, coc, rubric, start],
  );

  const score = useMemo(() => {
    const total = rubric.reduce((a, r) => a + r.points, 0) || 1;
    const got = rubric.reduce((a, r) => a + (mine?.results[r.key]?.passed ? r.points : 0), 0);
    return Math.round((got / total) * 1000) / 10;
  }, [rubric, mine]);

  const finish = useCallback(
    async (status: "completed" | "timed_out" | "abandoned" = "completed") => {
      const cur = useAssessmentStore.getState().active[coc];
      if (!cur) return null;
      const passed = score >= passingPct;
      const duration = Math.round((Date.now() - cur.startedAt) / 1000);
      if (cur.attemptId) {
        try {
          await backend().finishAttempt(cur.attemptId, {
            status,
            score,
            passed,
            completed_at: new Date().toISOString(),
            duration_seconds: duration,
          });
        } catch {
          /* ignore */
        }
      }
      store.setResult(coc, { score, passed, at: Date.now(), status });
      store.set(coc, undefined);
      return { score, passed, duration };
    },
    [coc, score, passingPct, store],
  );

  // Countdown
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!mine?.deadline) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [mine?.deadline]);
  const remainingSec = mine?.deadline ? Math.max(0, Math.round((mine.deadline - now) / 1000)) : null;
  useEffect(() => {
    if (remainingSec === 0) finish("timed_out");
  }, [remainingSec, finish]);

  return {
    mode,
    locked,
    timeLimitMin,
    passingPct,
    rubric,
    active: mine ?? null,
    results: mine?.results ?? {},
    score,
    remainingSec,
    elapsedSec: mine ? Math.round((now - mine.startedAt) / 1000) : 0,
    lastResult: store.lastResult[coc] ?? null,
    start,
    logStep,
    finish,
  };
}

export type AssessmentApi = ReturnType<typeof useAssessment>;
