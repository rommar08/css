"use client";
// Content hooks: read checklist steps, target configs and faults (defaults + CMS overrides).
import { useMemo } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import type { AdminScenario, CocId, ScenarioKind } from "@/lib/types";
import type { Coc2ClientTarget, Coc2RouterTarget, Coc3Target, FaultDef } from "./defaults";
import { DEFAULT_TARGETS } from "./defaults";

export function useContent(coc: CocId, kind: ScenarioKind, opts: { includeDisabled?: boolean } = {}): AdminScenario[] {
  const { content } = useAuth();
  return useMemo(
    () => content.filter((c) => c.coc === coc && c.kind === kind && (opts.includeDisabled || c.enabled)),
    [content, coc, kind, opts.includeDisabled],
  );
}

export function useChecklist(coc: CocId) {
  return useContent(coc, "checklist_step");
}

/** Faults enabled for COC 4 with their typed definition. */
export function useFaults(): (AdminScenario & { def: FaultDef })[] {
  const list = useContent(4, "fault");
  return useMemo(() => list.map((f) => ({ ...f, def: f.config as unknown as FaultDef })), [list]);
}

function useTarget<T>(key: string): T {
  const { content } = useAuth();
  return useMemo(() => {
    const row = content.find((c) => c.key === key) ?? DEFAULT_TARGETS.find((d) => d.key === key)!;
    const fallback = DEFAULT_TARGETS.find((d) => d.key === key)!.config;
    return { ...fallback, ...row.config } as unknown as T;
  }, [content, key]);
}

export const useCoc2RouterTarget = () => useTarget<Coc2RouterTarget>("target.coc2.router");
export const useCoc2ClientTarget = () => useTarget<Coc2ClientTarget>("target.coc2.client");
export const useCoc3Target = () => useTarget<Coc3Target>("target.coc3.server");
