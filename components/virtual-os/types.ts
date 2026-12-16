// ════════════════════════════════════════════════════════════════════════════
// Virtual OS app registry contract.
// Each app is a React component rendered inside a desktop window (>=1024px) or
// a full-screen mobile app view (<1024px). Apps read/write the shared lab state
// via `useLab()` from "@/lib/store/lab" and the engine in "@/lib/sim/net".
// ════════════════════════════════════════════════════════════════════════════
import type { ComponentType } from "react";
import type { LucideIcon } from "lucide-react";
import type { MachineKey } from "@/lib/sim/types";

export interface VosAppProps {
  /** Machine this app instance runs on. */
  machine: MachineKey;
  windowId: string;
  /** Optional launch argument (e.g. a tab or object to focus). */
  args?: unknown;
  /** Open another app on the same machine. */
  openApp: (appId: string, args?: unknown) => void;
  close: () => void;
}

export interface VosAppDef {
  id: string; // "cmd", "server-manager", "aduc", ...
  title: string;
  icon: LucideIcon;
  machines: MachineKey[]; // where the app is available
  category: "system" | "server" | "network" | "tools";
  component: ComponentType<VosAppProps>;
  defaultSize?: { w: number; h: number };
  /** Show as a desktop shortcut */
  desktop?: boolean;
  /** Pin to taskbar / dock */
  pinned?: boolean;
}
