"use client";
// ════════════════════════════════════════════════════════════════════════════
// Global persistent Virtual Lab store (zustand). Persisted to localStorage and
// synced to Supabase `trainee_progress.lab_state` by useLabSync().
// ════════════════════════════════════════════════════════════════════════════
import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { initialLabState, LAB_STATE_VERSION } from "@/lib/sim/initial";
import { requestLease } from "@/lib/sim/net";
import type { LabState, MachineKey } from "@/lib/sim/types";

export interface LabStore extends LabState {
  /** Immutable-style update: recipe receives a deep clone (draft) it may mutate freely. */
  update: (recipe: (draft: LabState) => void) => void;
  setActiveMachine: (k: MachineKey) => void;
  /** Reboot a machine: applies pending hostname/domain, flushes DNS cache, renews DHCP. */
  reboot: (k: MachineKey) => void;
  renewLease: (k: MachineKey) => boolean;
  releaseLease: (k: MachineKey) => void;
  markCompleted: (stepKey: string, value?: boolean) => void;
  resetLab: () => void;
  resetSection: (section: keyof LabState) => void;
  hydrateFrom: (state: Partial<LabState>) => void;
  snapshot: () => LabState;
}

function pickState(s: LabStore): LabState {
  return {
    version: s.version,
    activeMachine: s.activeMachine,
    machines: s.machines,
    server: s.server,
    router: s.router,
    topology: s.topology,
    hardware: s.hardware,
    bios: s.bios,
    usb: s.usb,
    disk: s.disk,
    cable: s.cable,
    activeFaults: s.activeFaults,
    completed: s.completed,
    scratch: s.scratch,
    updatedAt: s.updatedAt,
  };
}

export const useLab = create<LabStore>()(
  persist(
    (set, get) => ({
      ...initialLabState(),

      update: (recipe) => {
        const draft = structuredClone(pickState(get()));
        recipe(draft);
        draft.updatedAt = Date.now();
        set(draft);
      },

      setActiveMachine: (k) => set({ activeMachine: k }),

      reboot: (k) =>
        get().update((d) => {
          const m = d.machines[k];
          if (m.pendingHostname) {
            m.hostname = m.pendingHostname;
            m.pendingHostname = null;
          }
          if (m.pendingDomain !== null) {
            m.domain = m.pendingDomain === "" ? null : m.pendingDomain;
            m.workgroup = m.domain ? "" : "WORKGROUP";
            m.pendingDomain = null;
            if (m.domain) m.networkProfile = "Domain";
          }
          m.pendingReboot = false;
          m.powered = true;
          m.dnsCache = [];
          if (k === "client") m.loggedInUser = m.domain ? m.loggedInUser : "Trainee";
          if (m.nic.dhcp) m.nic.lease = requestLease(d, k);
        }),

      renewLease: (k) => {
        let ok = false;
        get().update((d) => {
          d.machines[k].nic.lease = requestLease(d, k);
          ok = !!d.machines[k].nic.lease;
        });
        return ok;
      },

      releaseLease: (k) =>
        get().update((d) => {
          d.machines[k].nic.lease = null;
        }),

      markCompleted: (stepKey, value = true) =>
        get().update((d) => {
          d.completed[stepKey] = value;
        }),

      resetLab: () => set({ ...initialLabState() }),

      resetSection: (section) =>
        get().update((d) => {
          const fresh = initialLabState();
          (d as unknown as Record<string, unknown>)[section] = (fresh as unknown as Record<string, unknown>)[section];
        }),

      hydrateFrom: (state) => {
        if (!state || typeof state !== "object") return;
        const base = initialLabState();
        set({ ...base, ...state, version: LAB_STATE_VERSION } as LabState);
      },

      snapshot: () => pickState(get()),
    }),
    {
      name: "css-nc2-lab-state",
      version: LAB_STATE_VERSION,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => pickState(s as LabStore),
      merge: (persisted, current) => ({ ...current, ...(persisted as Partial<LabState>) }),
    },
  ),
);

/** Read-only helper for non-React code. */
export const labSnapshot = () => useLab.getState().snapshot();
