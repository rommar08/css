"use client";
// Responsive Virtual Computer Shell:
// - >=1024px: Multi-window Desktop OS (movable/resizable windows, Start menu, taskbar, system tray)
// - <1024px: Full-screen Mobile OS shell (bottom dock, swipeable/tabbed app switcher)
// - Switcher between Server (SRV-DC01), Client (PC-CLIENT01), and Network Topology
import { useEffect, useRef, useState } from "react";
import {
  Server, Monitor, GitBranch, Power, RotateCcw, Wifi, WifiOff, AlertTriangle,
  Minus, Square, X, LayoutGrid, UserCheck, ChevronLeft, Layers,
} from "lucide-react";
import { useLab } from "@/lib/store/lab";
import { computeGroupPolicy, domainJoinError, effectiveIp, ROUTER_LAB_GATEWAY } from "@/lib/sim/net";
import type { MachineKey } from "@/lib/sim/types";
import { ALL_APPS } from "./registry";
import { Badge, Button, cx } from "@/components/ui";

interface WinInstance {
  id: string;
  appId: string;
  args?: unknown;
  x: number;
  y: number;
  w: number;
  h: number;
  z: number;
  minimized: boolean;
  maximized: boolean;
}

function useIsDesktop() {
  const [desk, setDesk] = useState(true);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const fn = () => setDesk(mq.matches);
    fn();
    mq.addEventListener("change", fn);
    return () => mq.removeEventListener("change", fn);
  }, []);
  return desk;
}

export function VirtualComputer({
  initialMachine,
  height = "680px",
  className,
}: {
  initialMachine?: MachineKey;
  height?: string;
  className?: string;
}) {
  const lab = useLab();
  const [tab, setTab] = useState<MachineKey | "topology">(initialMachine ?? lab.activeMachine);
  const machine: MachineKey = tab === "topology" ? lab.activeMachine : tab;
  const isDesktop = useIsDesktop();

  useEffect(() => {
    if (initialMachine) {
      setTab(initialMachine);
      lab.setActiveMachine(initialMachine);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialMachine]);

  const [wins, setWins] = useState<Record<MachineKey, WinInstance[]>>({
    server: [{ id: "w-sm", appId: "server-manager", x: 36, y: 24, w: 740, h: 470, z: 2, minimized: false, maximized: false }],
    client: [{ id: "w-cmd", appId: "cmd", x: 40, y: 28, w: 660, h: 420, z: 2, minimized: false, maximized: false }],
  });
  const [mobileActive, setMobileActive] = useState<Record<MachineKey, string | null>>({ server: "server-manager", client: "cmd" });
  const [mobileSwitcher, setMobileSwitcher] = useState(false);
  const [startOpen, setStartOpen] = useState(false);
  const [loginModal, setLoginModal] = useState(false);
  const [restarting, setRestarting] = useState<MachineKey | null>(null);
  const zTop = useRef(10);

  const apps = ALL_APPS.filter((a) => a.machines.includes(machine));
  const m = lab.machines[machine];
  const eff = effectiveIp(lab, machine);

  const openApp = (appId: string, args?: unknown) => {
    const def = ALL_APPS.find((a) => a.id === appId);
    if (!def || !def.machines.includes(machine)) return;
    setStartOpen(false);
    setMobileSwitcher(false);
    zTop.current += 1;
    setWins((prev) => {
      const list = prev[machine];
      const existing = list.find((w) => w.appId === appId);
      if (existing) {
        return { ...prev, [machine]: list.map((w) => (w.id === existing.id ? { ...w, minimized: false, z: zTop.current, args: args ?? w.args } : w)) };
      }
      const offset = (list.length % 5) * 22;
      const nw: WinInstance = {
        id: `${appId}-${Date.now()}`,
        appId,
        args,
        x: 28 + offset,
        y: 20 + offset,
        w: def.defaultSize?.w ?? 660,
        h: def.defaultSize?.h ?? 440,
        z: zTop.current,
        minimized: false,
        maximized: false,
      };
      return { ...prev, [machine]: [...list, nw] };
    });
    setMobileActive((p) => ({ ...p, [machine]: appId }));
  };

  const closeWin = (id: string, appId: string) => {
    setWins((prev) => {
      const rest = prev[machine].filter((w) => w.id !== id);
      if (mobileActive[machine] === appId) {
        setMobileActive((p) => ({ ...p, [machine]: rest[rest.length - 1]?.appId ?? null }));
      }
      return { ...prev, [machine]: rest };
    });
  };

  const focusWin = (id: string) => {
    zTop.current += 1;
    setWins((p) => ({ ...p, [machine]: p[machine].map((w) => (w.id === id ? { ...w, z: zTop.current, minimized: false } : w)) }));
  };

  const doReboot = (k: MachineKey) => {
    setStartOpen(false);
    setRestarting(k);
    setTimeout(() => {
      lab.reboot(k);
      setRestarting(null);
      if (k === "client" && useLab.getState().machines.client.domain) setLoginModal(true);
    }, 900);
  };

  const switchMachine = (next: MachineKey | "topology") => {
    setTab(next);
    setStartOpen(false);
    if (next !== "topology") lab.setActiveMachine(next);
  };

  const srvEff = effectiveIp(lab, "server");
  const cliEff = effectiveIp(lab, "client");

  return (
    <div style={{ height }} className={cx("flex flex-col overflow-hidden rounded-lg border border-slate-800 bg-ink text-slate-100 elev-2", className)}>
      {/* Top Machine & Topology Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-[#0B1220] px-2.5 py-1.5 text-xs">
        <div className="flex flex-wrap items-center gap-1">
          {([
            ["server", Server, lab.machines.server.hostname, srvEff.ip || srvEff.state],
            ["client", Monitor, lab.machines.client.hostname, cliEff.ip || cliEff.state],
          ] as const).map(([k, Icon, host, ip]) => (
            <button
              key={k}
              onClick={() => switchMachine(k)}
              className={cx(
                "flex items-center gap-1.5 rounded px-2.5 py-1 font-medium transition-colors",
                tab === k ? "bg-accent text-white" : "text-slate-300 hover:bg-ink-2",
              )}
            >
              <Icon size={13} />
              <span className="font-mono">{host}</span>
              <span className={cx("hidden font-mono text-[11px] sm:inline", tab === k ? "text-blue-100" : "text-slate-400")}>({ip})</span>
            </button>
          ))}
          <button
            onClick={() => switchMachine("topology")}
            className={cx("flex items-center gap-1.5 rounded px-2.5 py-1 font-medium", tab === "topology" ? "bg-accent text-white" : "text-slate-300 hover:bg-ink-2")}
          >
            <GitBranch size={13} /> Topology
          </button>
        </div>

        {tab !== "topology" && (
          <div className="flex items-center gap-2">
            {machine === "client" && m.domain && (
              <button onClick={() => setLoginModal(true)} className="flex items-center gap-1 rounded border border-slate-700 bg-ink-2 px-2 py-0.5 text-[11px] hover:border-accent">
                <UserCheck size={12} /> Switch User (<span className="font-mono">{m.loggedInUser}</span>)
              </button>
            )}
            <button onClick={() => doReboot(machine)} className="flex items-center gap-1 rounded border border-slate-700 bg-ink-2 px-2 py-0.5 text-[11px] hover:border-accent" title="Restart machine">
              <RotateCcw size={12} /> Restart
            </button>
          </div>
        )}
      </div>

      {/* Pending reboot banner */}
      {tab !== "topology" && m.pendingReboot && (
        <div className="flex items-center justify-between bg-amber-500/20 px-3 py-1 text-xs text-amber-200">
          <span>System changes (hostname / domain membership) require a restart to take effect.</span>
          <button onClick={() => doReboot(machine)} className="rounded bg-warn px-2 py-0.5 font-semibold text-ink">Restart now</button>
        </div>
      )}

      {/* Body */}
      {tab === "topology" ? (
        <TopologyView />
      ) : restarting === machine ? (
        <div className="grid flex-1 place-items-center bg-ink">
          <div className="flex flex-col items-center gap-3 text-sm text-slate-300">
            <span className="h-6 w-6 animate-spin rounded-full border-2 border-accent border-r-transparent" />
            <span className="font-mono">Restarting {m.pendingHostname ?? m.hostname}…</span>
          </div>
        </div>
      ) : !m.powered ? (
        <div className="grid flex-1 place-items-center bg-black">
          <Button onClick={() => lab.update((d) => { d.machines[machine].powered = true; })}><Power size={15} /> Power On {m.hostname}</Button>
        </div>
      ) : isDesktop ? (
        <DesktopShell
          machine={machine}
          apps={apps}
          wins={wins[machine]}
          setWins={(fn) => setWins((p) => ({ ...p, [machine]: fn(p[machine]) }))}
          openApp={openApp}
          closeWin={closeWin}
          focusWin={focusWin}
          startOpen={startOpen}
          setStartOpen={setStartOpen}
          onReboot={() => doReboot(machine)}
          onSwitchUser={() => setLoginModal(true)}
          eff={eff}
        />
      ) : (
        <MobileShell
          machine={machine}
          apps={apps}
          wins={wins[machine]}
          activeAppId={mobileActive[machine]}
          setActiveAppId={(id) => setMobileActive((p) => ({ ...p, [machine]: id }))}
          switcher={mobileSwitcher}
          setSwitcher={setMobileSwitcher}
          openApp={openApp}
          closeWin={closeWin}
          eff={eff}
        />
      )}

      {loginModal && <DomainLoginOverlay onClose={() => setLoginModal(false)} />}
    </div>
  );
}

// ─── Desktop Multi-Window OS (>=1024px) ─────────────────────────────────────
function DesktopShell({
  machine, apps, wins, setWins, openApp, closeWin, focusWin, startOpen, setStartOpen, onReboot, onSwitchUser, eff,
}: {
  machine: MachineKey;
  apps: typeof ALL_APPS;
  wins: WinInstance[];
  setWins: (fn: (w: WinInstance[]) => WinInstance[]) => void;
  openApp: (id: string, args?: unknown) => void;
  closeWin: (id: string, appId: string) => void;
  focusWin: (id: string) => void;
  startOpen: boolean;
  setStartOpen: (v: boolean) => void;
  onReboot: () => void;
  onSwitchUser: () => void;
  eff: ReturnType<typeof effectiveIp>;
}) {
  const lab = useLab();
  const m = lab.machines[machine];
  const dragRef = useRef<{ id: string; mode: "move" | "resize"; sx: number; sy: number; ox: number; oy: number; ow: number; oh: number } | null>(null);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      const dx = e.clientX - d.sx;
      const dy = e.clientY - d.sy;
      setWins((list) =>
        list.map((w) =>
          w.id !== d.id
            ? w
            : d.mode === "move"
              ? { ...w, x: Math.max(0, d.ox + dx), y: Math.max(0, d.oy + dy) }
              : { ...w, w: Math.max(360, d.ow + dx), h: Math.max(260, d.oh + dy) },
        ),
      );
    };
    const onUp = () => { dragRef.current = null; };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [setWins]);

  const topWinId = wins.filter((w) => !w.minimized).sort((a, b) => b.z - a.z)[0]?.id;

  return (
    <div className="grid-bg-dark relative flex flex-1 flex-col overflow-hidden select-none" onClick={() => startOpen && setStartOpen(false)}>
      {/* Desktop icons */}
      <div className="relative flex-1 overflow-hidden p-3">
        <div className="grid w-max grid-flow-col grid-rows-5 gap-2">
          {apps.filter((a) => a.desktop).map((a) => (
            <button
              key={a.id}
              onDoubleClick={() => openApp(a.id)}
              onClick={() => openApp(a.id)}
              className="flex w-20 flex-col items-center gap-1 rounded p-1.5 text-center text-[11px] text-slate-200 hover:bg-white/10"
            >
              <div className="grid h-9 w-9 place-items-center rounded-md border border-slate-700 bg-ink-2 text-blue-400">
                <a.icon size={18} />
              </div>
              <span className="line-clamp-2 leading-tight">{a.title}</span>
            </button>
          ))}
        </div>

        {/* Watermark */}
        <div className="pointer-events-none absolute bottom-3 right-4 text-right font-mono text-[11px] text-slate-500">
          <div>{m.os}</div>
          <div>{m.hostname}{m.domain ? `.${m.domain}` : ` (${m.workgroup})`} · {m.loggedInUser}</div>
        </div>

        {/* Windows */}
        {wins.filter((w) => !w.minimized).map((w) => {
          const def = ALL_APPS.find((a) => a.id === w.appId);
          if (!def) return null;
          const Comp = def.component;
          const focused = w.id === topWinId;
          return (
            <div
              key={w.id}
              onPointerDown={() => focusWin(w.id)}
              style={w.maximized ? { inset: 0, zIndex: w.z } : { left: w.x, top: w.y, width: w.w, height: w.h, zIndex: w.z }}
              className={cx(
                "absolute flex flex-col overflow-hidden rounded-md border bg-white text-ink elev-3",
                focused ? "border-accent" : "border-slate-400",
              )}
            >
              <div
                onPointerDown={(e) => {
                  if (w.maximized) return;
                  focusWin(w.id);
                  dragRef.current = { id: w.id, mode: "move", sx: e.clientX, sy: e.clientY, ox: w.x, oy: w.y, ow: w.w, oh: w.h };
                }}
                className={cx("flex h-8 shrink-0 cursor-move items-center justify-between px-2.5 text-xs", focused ? "bg-ink text-white" : "bg-slate-200 text-slate-700")}
              >
                <div className="flex items-center gap-2 truncate font-medium">
                  <def.icon size={13} />
                  <span className="truncate">{def.title} — {m.hostname}</span>
                </div>
                <div className="flex items-center gap-0.5" onPointerDown={(e) => e.stopPropagation()}>
                  <button onClick={() => setWins((l) => l.map((x) => (x.id === w.id ? { ...x, minimized: true } : x)))} className="rounded p-1 hover:bg-white/15" aria-label="Minimize"><Minus size={12} /></button>
                  <button onClick={() => setWins((l) => l.map((x) => (x.id === w.id ? { ...x, maximized: !x.maximized } : x)))} className="rounded p-1 hover:bg-white/15" aria-label="Maximize"><Square size={11} /></button>
                  <button onClick={() => closeWin(w.id, w.appId)} className="rounded p-1 hover:bg-fault hover:text-white" aria-label="Close"><X size={13} /></button>
                </div>
              </div>
              <div className="min-h-0 flex-1 overflow-hidden select-text">
                <Comp machine={machine} windowId={w.id} args={w.args} openApp={openApp} close={() => closeWin(w.id, w.appId)} />
              </div>
              {!w.maximized && (
                <div
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    dragRef.current = { id: w.id, mode: "resize", sx: e.clientX, sy: e.clientY, ox: w.x, oy: w.y, ow: w.w, oh: w.h };
                  }}
                  className="absolute bottom-0 right-0 h-3.5 w-3.5 cursor-nwse-resize"
                />
              )}
            </div>
          );
        })}

        {/* Start menu */}
        {startOpen && (
          <div onClick={(e) => e.stopPropagation()} className="absolute bottom-2 left-2 z-[999] w-80 rounded-lg border border-slate-700 bg-ink/95 p-3 text-xs text-slate-100 backdrop-blur elev-3">
            <div className="mb-2 flex items-center justify-between border-b border-slate-800 pb-2">
              <div>
                <div className="font-semibold">{m.loggedInUser}</div>
                <div className="font-mono text-[11px] text-slate-400">{m.hostname}{m.domain ? `.${m.domain}` : ""}</div>
              </div>
              {machine === "client" && m.domain && <button onClick={() => { setStartOpen(false); onSwitchUser(); }} className="rounded border border-slate-700 px-2 py-1 hover:border-accent">Switch user</button>}
            </div>
            <div className="grid max-h-72 grid-cols-2 gap-1 overflow-y-auto">
              {apps.map((a) => (
                <button key={a.id} onClick={() => openApp(a.id)} className="flex items-center gap-2 rounded px-2 py-1.5 text-left hover:bg-ink-2">
                  <a.icon size={14} className="shrink-0 text-blue-400" />
                  <span className="truncate">{a.title}</span>
                </button>
              ))}
            </div>
            <div className="mt-2 flex justify-between border-t border-slate-800 pt-2">
              <button onClick={onReboot} className="flex items-center gap-1 rounded px-2 py-1 hover:bg-ink-2"><RotateCcw size={13} /> Restart</button>
              <button onClick={() => { setStartOpen(false); lab.update((d) => { d.machines[machine].powered = false; }); }} className="flex items-center gap-1 rounded px-2 py-1 text-red-300 hover:bg-ink-2"><Power size={13} /> Shut down</button>
            </div>
          </div>
        )}
      </div>

      {/* Taskbar */}
      <div className="flex h-10 shrink-0 items-center justify-between border-t border-slate-800 bg-[#0B1220] px-2 text-xs">
        <div className="flex min-w-0 items-center gap-1">
          <button onClick={(e) => { e.stopPropagation(); setStartOpen(!startOpen); }} className={cx("flex h-7 items-center gap-1.5 rounded px-2.5 font-semibold", startOpen ? "bg-accent text-white" : "bg-ink-2 text-white hover:bg-slate-700")}>
            <LayoutGrid size={13} /> Start
          </button>
          <div className="scroll-thin flex items-center gap-1 overflow-x-auto">
            {wins.map((w) => {
              const def = ALL_APPS.find((a) => a.id === w.appId);
              if (!def) return null;
              const active = w.id === topWinId && !w.minimized;
              return (
                <button
                  key={w.id}
                  onClick={() => (active ? setWins((l) => l.map((x) => (x.id === w.id ? { ...x, minimized: true } : x))) : focusWin(w.id))}
                  className={cx("flex h-7 max-w-44 items-center gap-1.5 truncate rounded border px-2", active ? "border-accent bg-ink-2 text-white" : "border-slate-800 text-slate-300 hover:bg-ink-2")}
                >
                  <def.icon size={12} className="shrink-0 text-blue-400" />
                  <span className="truncate">{def.title}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* System tray */}
        <div className="flex shrink-0 items-center gap-3 px-2 font-mono text-[11px] text-slate-300">
          <button onClick={() => openApp("network-settings")} className="flex items-center gap-1 hover:text-white" title="Network status">
            {eff.state !== "connected" ? <WifiOff size={13} className="text-fault" /> : eff.source === "apipa" ? <AlertTriangle size={13} className="text-warn" /> : <Wifi size={13} className="text-pass" />}
            <span>{eff.ip || "No link"}</span>
          </button>
          <span className="hidden sm:inline">{m.loggedInUser}</span>
        </div>
      </div>
    </div>
  );
}

// ─── Mobile / Tablet Full-Screen OS Shell (<1024px) ─────────────────────────
function MobileShell({
  machine, apps, wins, activeAppId, setActiveAppId, switcher, setSwitcher, openApp, closeWin, eff,
}: {
  machine: MachineKey;
  apps: typeof ALL_APPS;
  wins: WinInstance[];
  activeAppId: string | null;
  setActiveAppId: (id: string | null) => void;
  switcher: boolean;
  setSwitcher: (v: boolean) => void;
  openApp: (id: string, args?: unknown) => void;
  closeWin: (id: string, appId: string) => void;
  eff: ReturnType<typeof effectiveIp>;
}) {
  const lab = useLab();
  const m = lab.machines[machine];
  const activeDef = ALL_APPS.find((a) => a.id === activeAppId && a.machines.includes(machine));
  const activeWin = wins.find((w) => w.appId === activeAppId);

  return (
    <div className="flex flex-1 flex-col overflow-hidden bg-ink">
      {/* Mobile status bar */}
      <div className="flex items-center justify-between border-b border-slate-800 bg-[#0B1220] px-3 py-1 font-mono text-[11px] text-slate-300">
        <span>{m.hostname} · {m.loggedInUser}</span>
        <span className={eff.state !== "connected" ? "text-fault" : eff.source === "apipa" ? "text-warn" : "text-pass"}>{eff.ip || eff.state}</span>
      </div>

      {/* Main viewport */}
      <div className="min-h-0 flex-1 overflow-hidden">
        {switcher ? (
          <div className="flex h-full flex-col p-3">
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="font-semibold">Open Apps ({wins.length}) — swipe horizontally</span>
              <button onClick={() => setSwitcher(false)} className="text-blue-400">Done</button>
            </div>
            {wins.length === 0 ? (
              <div className="grid flex-1 place-items-center text-xs text-slate-400">No open apps. Tap an icon below.</div>
            ) : (
              <div className="flex flex-1 snap-x snap-mandatory gap-3 overflow-x-auto pb-2">
                {wins.map((w) => {
                  const def = ALL_APPS.find((a) => a.id === w.appId);
                  if (!def) return null;
                  return (
                    <div key={w.id} className="flex w-64 shrink-0 snap-center flex-col justify-between rounded-lg border border-slate-700 bg-ink-2 p-3">
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-2 text-sm font-semibold"><def.icon size={16} className="text-blue-400" />{def.title}</span>
                        <button onClick={() => closeWin(w.id, w.appId)} className="rounded p-1 text-slate-400 hover:text-fault"><X size={14} /></button>
                      </div>
                      <Button size="sm" onClick={() => { setActiveAppId(w.appId); setSwitcher(false); }}>Switch to app</Button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : activeDef ? (
          <div className="flex h-full flex-col bg-white text-ink">
            <div className="flex items-center justify-between border-b border-line bg-ink px-2.5 py-1.5 text-xs text-white">
              <button onClick={() => setActiveAppId(null)} className="flex items-center gap-1 text-slate-300 hover:text-white">
                <ChevronLeft size={15} /> Home
              </button>
              <span className="truncate font-semibold">{activeDef.title}</span>
              <button onClick={() => activeWin && closeWin(activeWin.id, activeDef.id)} className="text-slate-300 hover:text-fault"><X size={14} /></button>
            </div>
            {/* Open app quick-tabs for rapid mobile switching */}
            {wins.length > 1 && (
              <div className="scroll-thin flex gap-1 overflow-x-auto border-b border-line bg-slate-100 px-2 py-1">
                {wins.map((w) => {
                  const d = ALL_APPS.find((a) => a.id === w.appId);
                  if (!d) return null;
                  return (
                    <button key={w.id} onClick={() => setActiveAppId(d.id)} className={cx("shrink-0 rounded px-2 py-0.5 text-[11px] font-medium", d.id === activeDef.id ? "bg-accent text-white" : "bg-white text-ink border border-line")}>
                      {d.title}
                    </button>
                  );
                })}
              </div>
            )}
            <div className="min-h-0 flex-1 overflow-hidden">
              <activeDef.component machine={machine} windowId={activeWin?.id ?? "m"} args={activeWin?.args} openApp={openApp} close={() => activeWin && closeWin(activeWin.id, activeDef.id)} />
            </div>
          </div>
        ) : (
          <div className="grid-bg-dark h-full overflow-y-auto p-4">
            <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
              {apps.map((a) => (
                <button key={a.id} onClick={() => openApp(a.id)} className="flex flex-col items-center gap-1.5 rounded-lg border border-slate-800 bg-ink-2/90 p-3 text-center text-xs hover:border-accent">
                  <a.icon size={20} className="text-blue-400" />
                  <span className="line-clamp-2 leading-tight">{a.title}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Dock */}
      <div className="flex h-12 shrink-0 items-center justify-around border-t border-slate-800 bg-[#0B1220] px-2">
        <button onClick={() => { setSwitcher(false); setActiveAppId(null); }} className={cx("flex flex-col items-center text-[10px]", !activeAppId && !switcher ? "text-blue-400" : "text-slate-400")}>
          <LayoutGrid size={16} /> Home
        </button>
        {apps.filter((a) => a.pinned).slice(0, 4).map((a) => (
          <button key={a.id} onClick={() => openApp(a.id)} className={cx("flex flex-col items-center text-[10px]", activeAppId === a.id && !switcher ? "text-blue-400" : "text-slate-400")}>
            <a.icon size={16} />
            <span className="max-w-16 truncate">{a.title.split(" ")[0]}</span>
          </button>
        ))}
        <button onClick={() => setSwitcher(!switcher)} className={cx("flex flex-col items-center text-[10px]", switcher ? "text-blue-400" : "text-slate-400")}>
          <Layers size={16} /> Apps ({wins.length})
        </button>
      </div>
    </div>
  );
}

// ─── Network Topology View ──────────────────────────────────────────────────
function TopologyView() {
  const lab = useLab();
  const srv = effectiveIp(lab, "server");
  const cli = effectiveIp(lab, "client");
  const t = lab.topology;

  return (
    <div className="grid-bg-dark flex-1 overflow-auto p-4 text-xs">
      <div className="mx-auto max-w-3xl space-y-4">
        <div className="rounded-lg border border-slate-800 bg-ink-2 p-4">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-sm font-semibold">Lab Network Topology (Layer 1 / Layer 3)</span>
            <Badge tone={t.switchPowered ? "pass" : "fault"}>24-Port Gigabit Switch: {t.switchPowered ? "ON" : "OFF"}</Badge>
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            <div className="rounded border border-slate-700 bg-ink p-3">
              <div className="font-semibold text-blue-400">{lab.machines.server.hostname} (Server)</div>
              <div className="mt-1 font-mono text-[11px]">IP: {srv.ip || "—"} ({srv.source})</div>
              <div className="font-mono text-[11px] text-slate-400">Mask: {srv.mask || "—"}</div>
              <div className="font-mono text-[11px] text-slate-400">Domain: {lab.server.domainName ?? "WORKGROUP"}</div>
              <button onClick={() => lab.update((d) => { d.topology.serverToSwitch = !d.topology.serverToSwitch; d.machines.server.nic.cableConnected = d.topology.serverToSwitch; })} className={cx("mt-2 w-full rounded border px-2 py-1 font-medium", t.serverToSwitch && lab.machines.server.nic.cableConnected ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300" : "border-red-500/40 bg-red-500/10 text-red-300")}>
                Patch Cable: {t.serverToSwitch && lab.machines.server.nic.cableConnected ? "Connected" : "Unplugged"}
              </button>
            </div>

            <div className="rounded border border-slate-700 bg-ink p-3">
              <div className="font-semibold text-blue-400">Core Switch & Lab Gateway</div>
              <div className="mt-1 font-mono text-[11px]">Gateway IP: {ROUTER_LAB_GATEWAY}</div>
              <div className="font-mono text-[11px] text-slate-400">Router Uplink: {t.switchToRouter ? "UP" : "DOWN"}</div>
              <div className="mt-2 flex gap-1.5">
                <button onClick={() => lab.update((d) => { d.topology.switchPowered = !d.topology.switchPowered; })} className="flex-1 rounded border border-slate-700 bg-ink-2 py-1 hover:border-accent">
                  {t.switchPowered ? "Power Off" : "Power On"}
                </button>
                <button onClick={() => lab.update((d) => { d.topology.switchToRouter = !d.topology.switchToRouter; })} className="flex-1 rounded border border-slate-700 bg-ink-2 py-1 hover:border-accent">
                  {t.switchToRouter ? "Unplug GW" : "Plug GW"}
                </button>
              </div>
            </div>

            <div className="rounded border border-slate-700 bg-ink p-3">
              <div className="font-semibold text-blue-400">{lab.machines.client.hostname} (Client)</div>
              <div className="mt-1 font-mono text-[11px]">IP: {cli.ip || "—"} ({cli.source})</div>
              <div className="font-mono text-[11px] text-slate-400">DNS: {cli.dns.join(", ") || "—"}</div>
              <div className="font-mono text-[11px] text-slate-400">User: {lab.machines.client.loggedInUser}</div>
              <button onClick={() => lab.update((d) => { d.topology.clientToSwitch = !d.topology.clientToSwitch; d.machines.client.nic.cableConnected = d.topology.clientToSwitch; })} className={cx("mt-2 w-full rounded border px-2 py-1 font-medium", t.clientToSwitch && lab.machines.client.nic.cableConnected ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300" : "border-red-500/40 bg-red-500/10 text-red-300")}>
                Patch Cable: {t.clientToSwitch && lab.machines.client.nic.cableConnected ? "Connected" : "Unplugged"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Client Domain Logon Screen ─────────────────────────────────────────────
function DomainLoginOverlay({ onClose }: { onClose: () => void }) {
  const lab = useLab();
  const nb = lab.server.netbiosName ?? "CSS";
  const dom = lab.machines.client.domain ?? "css.local";
  const [user, setUser] = useState(`${nb}\\${lab.server.users[0]?.username ?? "jdelacruz"}`);
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");

  const signInDomain = () => {
    const raw = user.includes("\\") ? user.split("\\")[1] : user.split("@")[0];
    const dcErr = domainJoinError(lab, "client", dom);
    if (dcErr) return setErr("We can't sign you in with this credential because your domain isn't available. Make sure your device is connected to your organization's network and DNS points to the Domain Controller.");
    const found = lab.server.users.find((u) => u.username.toLowerCase() === raw.toLowerCase());
    if (!found || found.password !== pw) return setErr("The user name or password is incorrect. Try again.");
    if (!found.enabled) return setErr("Your account has been disabled. Please see your system administrator.");
    lab.update((d) => {
      d.machines.client.loggedInUser = `${nb}\\${found.username}`;
    });
    const gp = computeGroupPolicy(useLab.getState(), "client");
    lab.update((d) => {
      d.machines.client.redirectedFolders = gp.redirected;
      d.machines.client.gpLastApplied = Date.now();
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[150] grid place-items-center bg-slate-950/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-sm rounded-xl border border-slate-700 bg-ink p-6 text-xs text-slate-100 elev-3">
        <div className="text-base font-semibold">Windows Sign-in — {lab.machines.client.hostname}</div>
        <div className="mt-0.5 text-slate-400">Sign in to: <span className="font-mono text-blue-400">{nb} ({dom})</span></div>
        <div className="mt-4 space-y-2.5">
          <div>
            <label className="mb-1 block text-slate-300">Domain\Username</label>
            <input value={user} onChange={(e) => setUser(e.target.value)} className="h-8 w-full rounded border border-slate-700 bg-ink-2 px-2.5 font-mono text-white" placeholder={`${nb}\\jdelacruz`} />
          </div>
          <div>
            <label className="mb-1 block text-slate-300">Password</label>
            <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} onKeyDown={(e) => e.key === "Enter" && signInDomain()} className="h-8 w-full rounded border border-slate-700 bg-ink-2 px-2.5 text-white" />
          </div>
          {err && <div className="rounded border border-red-500/40 bg-red-500/10 p-2 text-red-200">{err}</div>}
          <div className="flex justify-between gap-2 pt-2">
            <button onClick={() => { lab.update((d) => { d.machines.client.loggedInUser = "Trainee"; d.machines.client.redirectedFolders = []; }); onClose(); }} className="rounded border border-slate-700 px-3 py-1.5 text-slate-300 hover:bg-ink-2">
              Local (Trainee)
            </button>
            <div className="flex gap-2">
              <button onClick={onClose} className="rounded border border-slate-700 px-3 py-1.5 text-slate-300">Cancel</button>
              <button onClick={signInDomain} className="rounded bg-accent px-4 py-1.5 font-semibold text-white hover:bg-accent-hover">Sign in</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
