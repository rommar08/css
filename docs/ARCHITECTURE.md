# Architecture & Contracts (read before writing code)

Project root: `C:\Users\Rommar\.gemini\antigravity\scratch\tesda-css-nc2` — Next.js 16 (App Router, React 19, TypeScript strict), Tailwind CSS v4, zustand 5, lucide-react, Supabase.
Shell is **Windows PowerShell 5.1**: use `npx.cmd` / `npm.cmd` (not `npx`/`npm`), `;` instead of `&&`.

> Next.js 16 note: route `params`/`searchParams` are Promises; `useSearchParams()` needs a `<Suspense>` boundary. Almost everything in this app is a client component (`"use client"`).

## Design system (strict)
- Swiss-grid, utilitarian. 1px borders `border-line` (#E2E8F0), `elev-1/2/3` shadow utility classes, `rounded-md`/`rounded-lg`.
- Colors (Tailwind tokens defined in `app/globals.css`): `bg-canvas` #F8FAFC, `bg-surface`/`bg-white`, `bg-ink` #0F172A, `bg-ink-2` #1E293B, `text-muted`, `text-accent`/`bg-accent` cobalt #2563EB (`bg-accent-soft`), `pass` emerald #10B981 (`bg-pass-soft`), `warn` amber #F59E0B (`bg-warn-soft`), `fault` rose #EF4444 (`bg-fault-soft`). Slate scale from Tailwind is fine.
- **NEVER** use purple, violet, indigo, fuchsia, pink or any gradients.
- Fonts: `font-sans` = Inter (UI), `font-mono` = JetBrains Mono — use `font-mono` for IP addresses, MACs, terminal output, hardware diagnostics, pinouts.
- Helper classes: `grid-bg` (light blueprint grid), `grid-bg-dark`, `scroll-thin`.
- Must be fully responsive (phones ≥ 360px up to desktop). Every hardware/cabling interaction must support **drag-and-drop (mouse) AND tap-to-select/tap-to-place (touch)** — use `components/ui/DragTap.tsx` (`DragTapProvider`, `DragItem`, `DropTarget`, `DragTapHint`).

## Shared UI (`components/ui`)
- `index.tsx`: `Button` (variant primary|secondary|ghost|danger|success|dark, size sm|md|lg, loading), `Card` (title, subtitle, actions, padded), `Badge` (tone neutral|accent|pass|warn|fault|dark), `Label` (required → red *, otherwise "(optional)"), `Input` (mono, invalid), `Select`, `FieldError`, `Mono`, `Kbd`, `Toggle`, `Tabs`, `Modal` (open,onClose,title,footer,wide), `Stat`, `EmptyState`, `Spinner`, `cx()`.
- `Toast.tsx`: `const toast = useToast(); toast({ tone: "pass"|"warn"|"fault"|"info", title, body })`.
- `Hint.tsx`: `<Hint concise="…" detailed={<ol>…</ol>} official={a.mode==="official"} />` — adaptive guidance (detailed for Beginner/SHS/College, concise for TESDA Trainee/Retaker; hidden in official mode).
- `AssessmentBar.tsx`: `<AssessmentBar a={a} coc={1} title="Install and Configure Computer Systems" />` — sticky bar with mode, timer, score, PEC, submit.
- `components/layout/AppShell.tsx`: `PageHeader({ eyebrow, title, description, actions })` — use at top of every module page.

## Auth / profile / settings
`useAuth()` from `components/auth/AuthProvider.tsx` → `{ ready, session{userId,email}, profile, settings, content, hintLevel, isAdmin, refreshProfile, refreshContent, signOut }`.
Domain types in `lib/types.ts` (Profile, AppSettings, AdminScenario, AssessmentAttempt, AssessmentLog, KNOWLEDGE_LEVELS, composeFullName …).
Backend: `import { backend } from "@/lib/supabase"` → see `lib/supabase/types.ts` `Backend` interface (Supabase or local Demo Mode; same API).

## Assessment / PEC logging
`const a = useAssessment(coc)` from `lib/assessment.ts` → `{ mode, locked, timeLimitMin, passingPct, rubric, active, results, score, remainingSec, start, logStep, finish }`.
- Call `a.logStep(stepKey, passed, details?)` when a trainee completes/fails a PEC item. It auto-starts an attempt. Step keys MUST match `lib/content/defaults.ts` (`DEFAULT_STEPS` keys for COC 1–3; for COC 4 use `"coc4." + faultKey`, e.g. `"coc4.fault.apipa"`).
- In official mode, the first log per step is final; in practice mode re-logging overwrites. Show `a.results[key]` to render pass/fail ticks.
- If `a.locked`, render the AssessmentBar only (it shows a locked notice) and do not render the lab.

## Admin-controlled content (CMS)
`lib/content/hooks.ts`: `useChecklist(coc)`, `useContent(coc, kind)`, `useFaults()` (COC 4 faults with `.def: FaultDef`), `useCoc2RouterTarget()`, `useCoc2ClientTarget()`, `useCoc3Target()`. Never hard-code SSID / subnet / domain / OU names — read targets from these hooks so admins can change them. Defaults live in `lib/content/defaults.ts`.

## Persistent Virtual Lab state (single source of truth)
`useLab` zustand store in `lib/store/lab.ts` (persisted to localStorage + synced to Supabase `trainee_progress`).
- Read: `const machines = useLab(s => s.machines)`; write: `useLab.getState().update(d => { d.machines.client.nic.dns1 = "192.168.10.1"; })` (draft is a deep clone; mutate freely).
- Helpers: `reboot(k)`, `renewLease(k)`, `releaseLease(k)`, `setActiveMachine(k)`, `markCompleted(key)`, `resetSection(section)`, `resetLab()`.
- State shape: `lib/sim/types.ts` (`LabState`: machines.server/client, server (roles, AD, DHCP, DNS, GPOs, printers), router, topology, hardware, bios, usb, disk, cable, activeFaults, completed, scratch). `scratch: Record<string, unknown>` is for module-private persistent state (namespace keys, e.g. `scratch["coc2.client"]`).
- Initial/factory states: `lib/sim/initial.ts` (`assembledHardware()`, `installedDisk()`, `initialBios()` …).
- Network engine (pure): `lib/sim/net.ts` — `effectiveIp`, `linkUp`, `requestLease`, `dhcpServerProblem`, `ping`, `resolve`, `zoneLookup`, `domainJoinError`, `shareAccess`, `principalsFor`, `computeGroupPolicy`, IP helpers (`isValidIp`, `isValidMask`, `sameSubnet`, …). `ROUTER_LAB_GATEWAY = "192.168.10.254"`.
- Boot/POST engine: `lib/sim/boot.ts` — `simulateBoot(hw, bios, usb, disk, {usbInserted})` → stage `no-power | no-display-beep | no-post-shutdown | cmos-error | no-bootable | usb-installer | os`; `usbMatchesFirmware()`.

## Virtual OS
- App registry contract: `components/virtual-os/types.ts` (`VosAppDef`, `VosAppProps`).
- Server admin tools export `SERVER_APPS: VosAppDef[]` from `components/virtual-os/apps/server/index.ts`.
- `components/virtual-os/VirtualComputer.tsx` exports `VirtualComputer({ initialMachine?, height? })` — embeddable shell (used by `/virtual-computer` and COC 3/COC 4 pages).

## Folder ownership
`/components/auth`, `/components/admin`, `/components/coc1` … `/components/coc4`, `/components/virtual-os`, `/lib/supabase`. Only edit files in your owned folder unless told otherwise; if you need a change to a shared file (`lib/**`, `components/ui/**`), make it minimal and additive (don't break existing exports) and mention it in your report.
