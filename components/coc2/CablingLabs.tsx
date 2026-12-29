"use client";
// COC 2 Stations 1–3: T568A/T568B RJ45 Crimping, Patch Panel & Modular Jack Punch-Down, Multi-Speed LAN Cable Tester
import { useEffect, useState } from "react";
import { Scissors, Hammer, Play, Pause, RotateCcw, CheckCircle2 } from "lucide-react";
import { useLab } from "@/lib/store/lab";
import type { WireColor } from "@/lib/sim/types";
import type { AssessmentApi } from "@/lib/assessment";
import { DragItem, DragTapHint, DragTapProvider, DropTarget } from "@/components/ui/DragTap";
import { Badge, Button, Card, Mono, cx } from "@/components/ui";
import { useToast } from "@/components/ui/Toast";

export const T568B: WireColor[] = ["white-orange", "orange", "white-green", "blue", "white-blue", "green", "white-brown", "brown"];
export const T568A: WireColor[] = ["white-green", "green", "white-orange", "blue", "white-blue", "orange", "white-brown", "brown"];

export const WIRE_META: Record<WireColor, { short: string; label: string; bg: string; stripe?: string }> = {
  "white-orange": { short: "W/O", label: "White-Orange", bg: "#FFFFFF", stripe: "#EA580C" },
  orange: { short: "O", label: "Orange", bg: "#EA580C" },
  "white-green": { short: "W/G", label: "White-Green", bg: "#FFFFFF", stripe: "#16A34A" },
  blue: { short: "Bl", label: "Blue", bg: "#2563EB" },
  "white-blue": { short: "W/Bl", label: "White-Blue", bg: "#FFFFFF", stripe: "#2563EB" },
  green: { short: "G", label: "Green", bg: "#16A34A" },
  "white-brown": { short: "W/Br", label: "White-Brown", bg: "#FFFFFF", stripe: "#78350F" },
  brown: { short: "Br", label: "Brown", bg: "#78350F" },
};

export function WireChip({ color, className }: { color: WireColor; className?: string }) {
  const m = WIRE_META[color];
  return (
    <span className={cx("inline-flex items-center gap-1.5 rounded border border-slate-300 px-2 py-1 font-mono text-[11px] font-semibold", className)} style={{ backgroundColor: m.bg, color: m.stripe ? "#0F172A" : "#FFFFFF" }}>
      {m.stripe && <span className="h-3 w-1.5 rounded-xs" style={{ backgroundColor: m.stripe }} />}
      {m.short}
    </span>
  );
}

const arrEq = (a: (WireColor | null)[], b: WireColor[]) => a.length === 8 && a.every((v, i) => v === b[i]);

// ─── Station 1: RJ45 Straight-Through & Crossover Crimping ──────────────────
export function CrimpStation({ a, onTest }: { a: AssessmentApi; onTest: () => void }) {
  const lab = useLab();
  const toast = useToast();
  const [goal, setGoal] = useState<"straight" | "crossover">("straight");
  const [endA, setEndA] = useState<(WireColor | null)[]>(lab.cable.endA ?? Array(8).fill(null));
  const [endB, setEndB] = useState<(WireColor | null)[]>(lab.cable.endB ?? Array(8).fill(null));
  const [activeEnd, setActiveEnd] = useState<"A" | "B">("A");
  const [showRef, setShowRef] = useState(a.mode !== "official");

  const slots = activeEnd === "A" ? endA : endB;
  const setSlots = activeEnd === "A" ? setEndA : setEndB;

  const placeWire = (pinIdx: number, color: WireColor) => {
    setSlots((prev) => {
      const next = prev.map((c) => (c === color ? null : c));
      next[pinIdx] = color;
      return next;
    });
  };

  const crimpEnd = (which: "A" | "B") => {
    const arr = which === "A" ? endA : endB;
    if (arr.some((x) => !x)) return toast({ tone: "warn", title: `Insert all 8 wires on End ${which} before crimping` });
    lab.update((d) => {
      if (which === "A") { d.cable.endA = arr as WireColor[]; d.cable.crimpedA = true; }
      else { d.cable.endB = arr as WireColor[]; d.cable.crimpedB = true; }
      d.cable.openPins = [];
    });
    const nextA = which === "A" ? (arr as WireColor[]) : lab.cable.endA;
    const nextB = which === "B" ? (arr as WireColor[]) : lab.cable.endB;
    const cA = which === "A" ? true : lab.cable.crimpedA;
    const cB = which === "B" ? true : lab.cable.crimpedB;

    if (cA && cB && nextA && nextB) {
      const isStraight = (arrEq(nextA, T568B) && arrEq(nextB, T568B)) || (arrEq(nextA, T568A) && arrEq(nextB, T568A));
      const isCross = (arrEq(nextA, T568A) && arrEq(nextB, T568B)) || (arrEq(nextA, T568B) && arrEq(nextB, T568A));
      if (goal === "straight") a.logStep("coc2.cable.straight", isStraight, { endA: nextA, endB: nextB });
      else a.logStep("coc2.cable.crossover", isCross, { endA: nextA, endB: nextB });
      toast((goal === "straight" ? isStraight : isCross) ? { tone: "pass", title: `Both RJ45 ends crimped (${goal})!`, body: "Verify continuity in the LAN Cable Tester." } : { tone: "warn", title: "Crimped with pinout mismatch", body: "Run the LAN Cable Tester to inspect crossed/miswired pairs." });
    } else {
      toast({ tone: "info", title: `End ${which} crimped! Now terminate End ${which === "A" ? "B" : "A"}.` });
    }
  };

  return (
    <DragTapProvider>
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <DragTapHint className="flex-1" />
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant={goal === "straight" ? "primary" : "secondary"} onClick={() => setGoal("straight")}>Target: Straight-Through (T568B–T568B)</Button>
            <Button size="sm" variant={goal === "crossover" ? "primary" : "secondary"} onClick={() => setGoal("crossover")}>Target: Crossover (T568A–T568B)</Button>
            {a.mode !== "official" && <Button size="sm" variant="secondary" onClick={() => setShowRef(!showRef)}>{showRef ? "Hide" : "Show"} Pinout Chart</Button>}
          </div>
        </div>

        {showRef && (
          <div className="grid gap-3 rounded-lg border border-line bg-white p-3 text-xs sm:grid-cols-2">
            <div><div className="mb-1 font-semibold">T568B Standard (Pin 1 → 8)</div><div className="flex flex-wrap gap-1">{T568B.map((c, i) => <span key={c} className="flex items-center gap-0.5"><Mono>{i + 1}:</Mono><WireChip color={c} /></span>)}</div></div>
            <div><div className="mb-1 font-semibold">T568A Standard (Pin 1 → 8)</div><div className="flex flex-wrap gap-1">{T568A.map((c, i) => <span key={c} className="flex items-center gap-0.5"><Mono>{i + 1}:</Mono><WireChip color={c} /></span>)}</div></div>
          </div>
        )}

        <div className="grid gap-4 lg:grid-cols-[260px_1fr]">
          <Card title="Untwisted Cat6 Conductors" subtitle="Drag or tap a wire, then tap Pin 1–8">
            <div className="grid grid-cols-2 gap-2">
              {T568B.map((c) => (
                <DragItem key={c} id={c} type="wire" data={c} className="flex items-center justify-between rounded border border-line bg-canvas p-1.5 text-xs">
                  <WireChip color={c} />
                  {slots.includes(c) && <span className="font-mono text-[10px] text-muted">Pin {slots.indexOf(c) + 1}</span>}
                </DragItem>
              ))}
            </div>
            <div className="mt-3 flex gap-2">
              <Button size="sm" variant="secondary" className="w-full" onClick={() => { setSlots(Array(8).fill(null)); lab.update((d) => { if (activeEnd === "A") d.cable.crimpedA = false; else d.cable.crimpedB = false; }); }}>
                <Scissors size={13} /> Cut & Re-strip End {activeEnd}
              </Button>
            </div>
          </Card>

          <Card
            title={`RJ45 Plug — End ${activeEnd} (Clip Facing Down, Contacts Facing You)`}
            actions={
              <div className="flex gap-1.5">
                <Button size="sm" variant={activeEnd === "A" ? "primary" : "secondary"} onClick={() => setActiveEnd("A")}>End A {lab.cable.crimpedA ? "✓" : ""}</Button>
                <Button size="sm" variant={activeEnd === "B" ? "primary" : "secondary"} onClick={() => setActiveEnd("B")}>End B {lab.cable.crimpedB ? "✓" : ""}</Button>
              </div>
            }
          >
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
              {slots.map((c, i) => (
                <DropTarget
                  key={i}
                  accepts={["wire"]}
                  onDrop={(item) => placeWire(i, (item.data as WireColor) ?? (item.id as WireColor))}
                  className="flex h-28 flex-col items-center justify-between rounded-md border-2 border-line bg-canvas p-2"
                  label={`Pin ${i + 1}`}
                >
                  <span className="font-mono text-xs font-bold text-muted">Pin {i + 1}</span>
                  {c ? <WireChip color={c} /> : <span className="text-[11px] text-slate-400">empty</span>}
                  <span className="h-3 w-2 rounded-xs bg-amber-400" title="Gold contact" />
                </DropTarget>
              ))}
            </div>

            <div className="mt-4 flex flex-wrap justify-between gap-2">
              <div className="text-xs text-muted">
                Status: End A <b>{lab.cable.crimpedA ? "Crimped" : "Uncrimped"}</b> · End B <b>{lab.cable.crimpedB ? "Crimped" : "Uncrimped"}</b>
              </div>
              <div className="flex gap-2">
                <Button size="sm" onClick={() => crimpEnd(activeEnd)}><Hammer size={14} /> Crimp RJ45 End {activeEnd}</Button>
                <Button size="sm" variant="dark" disabled={!lab.cable.crimpedA || !lab.cable.crimpedB} onClick={onTest}>Open LAN Tester →</Button>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </DragTapProvider>
  );
}

// ─── Station 2: Patch Panel & Modular Jack (I/O) 110 Punch-Down Lab ─────────
export function PunchDownStation({ a }: { a: AssessmentApi }) {
  const lab = useLab();
  const toast = useToast();
  const saved = (lab.scratch["coc2.punch"] as { patch?: (WireColor | null)[]; jack?: (WireColor | null)[]; punchedP?: boolean[]; punchedJ?: boolean[] } | undefined) ?? {};
  const [target, setTarget] = useState<"patch" | "jack">("patch");
  const [bladeOut, setBladeOut] = useState(true);
  const [patchSlots, setPatchSlots] = useState<(WireColor | null)[]>(saved.patch ?? Array(8).fill(null));
  const [jackSlots, setJackSlots] = useState<(WireColor | null)[]>(saved.jack ?? Array(8).fill(null));
  const [punchedP, setPunchedP] = useState<boolean[]>(saved.punchedP ?? Array(8).fill(false));
  const [punchedJ, setPunchedJ] = useState<boolean[]>(saved.punchedJ ?? Array(8).fill(false));

  const slots = target === "patch" ? patchSlots : jackSlots;
  const setSlots = target === "patch" ? setPatchSlots : setJackSlots;
  const punched = target === "patch" ? punchedP : punchedJ;
  const setPunched = target === "patch" ? setPunchedP : setPunchedJ;

  const persist = (pS: (WireColor | null)[], jS: (WireColor | null)[], pP: boolean[], pJ: boolean[]) => {
    lab.update((d) => { d.scratch["coc2.punch"] = { patch: pS, jack: jS, punchedP: pP, punchedJ: pJ }; });
  };

  const punchAll = () => {
    if (slots.some((s) => !s)) return toast({ tone: "warn", title: "Seat all 8 conductors into the 110 IDC slots first" });
    if (!bladeOut) {
      a.logStep(target === "patch" ? "coc2.punch.patch" : "coc2.punch.jack", false, { reason: "Cut blade facing inward severed feed wire" });
      return toast({ tone: "fault", title: "Cut blade facing INWARD!", body: "You severed the cable side instead of the excess tail. Flip blade to face OUTWARD." });
    }
    const nextP = Array(8).fill(true);
    setPunched(nextP);
    if (target === "patch") persist(patchSlots, jackSlots, nextP, punchedJ);
    else persist(patchSlots, jackSlots, punchedP, nextP);

    const ok = arrEq(slots, T568B);
    a.logStep(target === "patch" ? "coc2.punch.patch" : "coc2.punch.jack", ok, { wiring: slots });
    toast(ok ? { tone: "pass", title: `${target === "patch" ? "Patch Panel Port #01" : "Keystone Modular Jack"} punched down (T568B)!` } : { tone: "warn", title: "Punched down, but color order does not match T568B" });
  };

  return (
    <DragTapProvider>
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <DragTapHint className="flex-1" />
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant={target === "patch" ? "primary" : "secondary"} onClick={() => setTarget("patch")}>24-Port Patch Panel (110 IDC)</Button>
            <Button size="sm" variant={target === "jack" ? "primary" : "secondary"} onClick={() => setTarget("jack")}>Keystone Modular Jack (I/O Port)</Button>
            <Button size="sm" variant={bladeOut ? "success" : "danger"} onClick={() => setBladeOut(!bladeOut)}>
              Impact Tool Blade: {bladeOut ? "CUT SIDE OUT (Correct)" : "CUT SIDE IN (Wrong!)"}
            </Button>
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-[260px_1fr]">
          <Card title="Cat6 Wire Conductors">
            <div className="grid grid-cols-2 gap-2">
              {T568B.map((c) => (
                <DragItem key={c} id={`pd-${c}`} type="pwire" data={c} className="rounded border border-line bg-canvas p-1.5">
                  <WireChip color={c} />
                </DragItem>
              ))}
            </div>
          </Card>

          <Card
            title={target === "patch" ? "Rear 110 IDC Block — Patch Panel Port #01 (T568B Labels)" : "Keystone RJ45 Modular Wall Jack (T568B IDC Slots)"}
            actions={<Button size="sm" variant="secondary" onClick={() => { setSlots(Array(8).fill(null)); setPunched(Array(8).fill(false)); }}>Clear Block</Button>}
          >
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
              {slots.map((c, i) => (
                <DropTarget
                  key={i}
                  accepts={["pwire"]}
                  onDrop={(item) => {
                    const col = item.data as WireColor;
                    const next = slots.map((x) => (x === col ? null : x));
                    next[i] = col;
                    setSlots(next);
                  }}
                  className={cx("flex h-28 flex-col items-center justify-between rounded border-2 p-2", punched[i] ? "border-emerald-500 bg-pass-soft" : "border-line bg-canvas")}
                >
                  <span className="font-mono text-[10px] text-muted">IDC {i + 1}</span>
                  {a.mode !== "official" && <span className="font-mono text-[10px] text-slate-400">({WIRE_META[T568B[i]].short})</span>}
                  {c ? <WireChip color={c} /> : <span className="text-[10px] text-slate-400">slot</span>}
                  {punched[i] && <CheckCircle2 size={12} className="text-pass" />}
                </DropTarget>
              ))}
            </div>
            <div className="mt-4 flex justify-end">
              <Button size="sm" onClick={punchAll}><Hammer size={14} /> Punch Down & Trim Excess (110 Impact Tool)</Button>
            </div>
          </Card>
        </div>
      </div>
    </DragTapProvider>
  );
}

// ─── Station 3: Multi-Speed LAN Cable Tester ────────────────────────────────
export function evaluateCablePins(endA: WireColor[] | null, endB: WireColor[] | null, openPins: number[] = []) {
  if (!endA || !endB) return null;
  // For each Master pin 1..8 (idx 0..7), find which pin on Remote has the same wire color
  return endA.map((colorA, idx) => {
    if (openPins.includes(idx)) return { masterPin: idx + 1, remotePin: null as number | null, status: "open" as const };
    const matches = endB.map((c, j) => (c === colorA ? j + 1 : -1)).filter((x) => x > 0);
    if (matches.length === 0) return { masterPin: idx + 1, remotePin: null, status: "open" as const };
    if (matches.length > 1) return { masterPin: idx + 1, remotePin: matches[0], status: "short" as const };
    return { masterPin: idx + 1, remotePin: matches[0], status: matches[0] === idx + 1 ? ("ok" as const) : ("crossed" as const) };
  });
}

export function LanTesterStation({ a }: { a?: AssessmentApi }) {
  const lab = useLab();
  const toast = useToast();
  const [speed, setSpeed] = useState<"fast" | "slow" | "paused">("fast");
  const [step, setStep] = useState(0);

  const map = evaluateCablePins(lab.cable.endA, lab.cable.endB, lab.cable.openPins);

  useEffect(() => {
    if (speed === "paused" || !map) return;
    const t = setInterval(() => setStep((s) => (s + 1) % 8), speed === "fast" ? 350 : 850);
    return () => clearInterval(t);
  }, [speed, map]);

  const recordTest = () => {
    if (!map || !lab.cable.crimpedA || !lab.cable.crimpedB) {
      return toast({ tone: "warn", title: "Terminate and crimp both RJ45 ends first" });
    }
    const isStraight = map.every((m, i) => m.remotePin === i + 1 && m.status === "ok") && (arrEq(lab.cable.endA!, T568B) || arrEq(lab.cable.endA!, T568A));
    const crossMap = [3, 6, 1, 4, 5, 2, 7, 8];
    const isCross = map.every((m, i) => m.remotePin === crossMap[i]) && ((arrEq(lab.cable.endA!, T568A) && arrEq(lab.cable.endB!, T568B)) || (arrEq(lab.cable.endA!, T568B) && arrEq(lab.cable.endB!, T568A)));
    const pass = isStraight || isCross;

    lab.update((d) => { d.cable.lastTest = map.map((m) => m.status); });
    a?.logStep("coc2.test.lan", pass, { sequence: map.map((m) => m.remotePin ?? 0).join("-") });
    toast(pass ? { tone: "pass", title: `LAN Tester PASS (${isStraight ? "1-2-3-4-5-6-7-8 Straight-Through" : "1-3 / 2-6 Crossover"})` } : { tone: "fault", title: "Cable Fault Detected!", body: `Remote sequence: ${map.map((m) => m.remotePin ?? "X").join("-")}` });
  };

  const current = map?.[step];

  return (
    <Card
      title="Dual-Unit RJ45 LAN Cable Continuity Tester (Master + Remote)"
      actions={
        <div className="flex gap-1.5">
          <Button size="sm" variant={speed === "fast" ? "primary" : "secondary"} onClick={() => setSpeed("fast")}><Play size={12} /> Fast</Button>
          <Button size="sm" variant={speed === "slow" ? "primary" : "secondary"} onClick={() => setSpeed("slow")}>Slow (S)</Button>
          <Button size="sm" variant={speed === "paused" ? "primary" : "secondary"} onClick={() => setSpeed("paused")}><Pause size={12} /> Step</Button>
          {speed === "paused" && <Button size="sm" variant="secondary" onClick={() => setStep((s) => (s + 1) % 8)}><RotateCcw size={12} /> Next LED</Button>}
        </div>
      }
    >
      {!map ? (
        <div className="py-8 text-center text-xs text-muted">No terminated patch cable loaded. Crimp End A & End B in the Cabling tab first.</div>
      ) : (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            {/* Master Unit */}
            <div className="rounded-lg border border-slate-700 bg-ink p-4 text-white">
              <div className="mb-3 font-mono text-xs font-semibold text-slate-300">MASTER UNIT (TX)</div>
              <div className="grid grid-cols-8 gap-1.5">
                {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => {
                  const lit = step + 1 === n;
                  return (
                    <div key={n} className="flex flex-col items-center gap-1 font-mono text-xs">
                      <span className={cx("h-4 w-4 rounded-full border", lit ? "border-emerald-300 bg-pass" : "border-slate-700 bg-slate-800")} />
                      <span>{n}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Remote Unit */}
            <div className="rounded-lg border border-slate-700 bg-ink p-4 text-white">
              <div className="mb-3 font-mono text-xs font-semibold text-slate-300">REMOTE TERMINATOR (RX)</div>
              <div className="grid grid-cols-8 gap-1.5">
                {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => {
                  const lit = current?.remotePin === n;
                  const bad = lit && current?.status !== "ok";
                  return (
                    <div key={n} className="flex flex-col items-center gap-1 font-mono text-xs">
                      <span className={cx("h-4 w-4 rounded-full border", lit ? (bad ? "border-amber-300 bg-warn" : "border-emerald-300 bg-pass") : "border-slate-700 bg-slate-800")} />
                      <span>{n}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-line bg-canvas px-3 py-2 text-xs">
            <div>
              Remote LED Sequence: <Mono className="font-semibold">{map.map((m) => m.remotePin ?? "OPEN").join(" - ")}</Mono>
            </div>
            <div className="flex gap-2">
              {map.some((m) => m.status === "open") && <Badge tone="fault">Open Wire Detected</Badge>}
              {map.some((m) => m.status === "crossed") && <Badge tone="warn">Crossed / Swapped Pair</Badge>}
              {map.every((m) => m.status === "ok") && <Badge tone="pass">1→8 Continuity OK</Badge>}
              {a && <Button size="sm" onClick={recordTest}>Record Tester Result</Button>}
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}
