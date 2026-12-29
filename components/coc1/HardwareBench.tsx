"use client";
// COC 1 Stations 1 & 2: OHS & Tools Prep + Full Hardware Assembly & Disassembly (DragTap)
import { useState } from "react";
import { ShieldCheck, AlertTriangle, RotateCw, Power, Wrench, CheckCircle2 } from "lucide-react";
import { useLab } from "@/lib/store/lab";
import { simulateBoot } from "@/lib/sim/boot";
import type { FrontPanelPin } from "@/lib/sim/types";
import type { AssessmentApi } from "@/lib/assessment";
import { DragItem, DragTapHint, DragTapProvider, DropTarget } from "@/components/ui/DragTap";
import { Badge, Button, Card, Mono, cx } from "@/components/ui";
import { useToast } from "@/components/ui/Toast";

const TOOLS = [
  { id: "wrist-strap", name: "Anti-Static Wrist Strap", required: true, ppe: true },
  { id: "phillips", name: "Phillips #2 Screwdriver", required: true },
  { id: "thermal-paste", name: "Thermal Compound Syringe", required: true },
  { id: "multimeter", name: "Digital Multimeter", required: true },
  { id: "lan-tester", name: "RJ45 LAN Cable Tester", required: true },
  { id: "crimper", name: "Modular Crimping Tool", required: true },
  { id: "magnet-driver", name: "High-Power Magnet Bar (Hazard)", required: false },
  { id: "wet-cloth", name: "Soaked Rag (ESD/Short Hazard)", required: false },
];

export interface OhsScratch {
  tray: string[];
  strapClipped: boolean;
  penalties: number;
}

export function useOhsState() {
  const raw = useLab((s) => s.scratch["coc1.ohs"]) as OhsScratch | undefined;
  return raw ?? { tray: [], strapClipped: false, penalties: 0 };
}

export function OhsStation({ a, onNext }: { a: AssessmentApi; onNext: () => void }) {
  const lab = useLab();
  const ohs = useOhsState();
  const toast = useToast();

  const patch = (fn: (d: OhsScratch) => OhsScratch) =>
    lab.update((d) => {
      const cur = (d.scratch["coc1.ohs"] as OhsScratch | undefined) ?? { tray: [], strapClipped: false, penalties: 0 };
      d.scratch["coc1.ohs"] = fn(cur);
    });

  const verifyOhs = () => {
    const reqIds = TOOLS.filter((t) => t.required).map((t) => t.id);
    const hasAllReq = reqIds.every((id) => ohs.tray.includes(id));
    const hazards = ohs.tray.filter((id) => !reqIds.includes(id));
    const ppeOk = ohs.tray.includes("wrist-strap") && ohs.strapClipped;

    a.logStep("coc1.ohs.ppe", ppeOk, { strapClipped: ohs.strapClipped });
    a.logStep("coc1.ohs.tools", hasAllReq && hazards.length === 0, { selected: ohs.tray, hazards });

    if (!ppeOk) {
      patch((c) => ({ ...c, penalties: c.penalties + 1 }));
      toast({ tone: "fault", title: "OHS Safety Penalty!", body: "You must select AND clip the anti-static wrist strap to unpainted chassis metal." });
      return;
    }
    if (!hasAllReq || hazards.length > 0) {
      toast({ tone: "warn", title: "Check tool selection", body: hazards.length ? "Remove hazardous items from your workbench." : "Include all 6 required CSS tools." });
      return;
    }
    toast({ tone: "pass", title: "OHS & Tools verified", body: "Proceeding to Hardware Assembly." });
    onNext();
  };

  return (
    <DragTapProvider>
      <div className="space-y-3">
        <DragTapHint />
        <div className="grid gap-4 md:grid-cols-2">
          <Card title="Tool Cabinet (Drag or Tap)" subtitle="Pick PPE and standard CSS NC II tools; avoid hazards.">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {TOOLS.map((t) => {
                const picked = ohs.tray.includes(t.id);
                return (
                  <DragItem key={t.id} id={t.id} type="tool" disabled={picked} className="rounded-md border border-line bg-canvas p-2.5 text-xs font-medium">
                    <div className="flex items-center justify-between gap-2">
                      <span>{t.name}</span>
                      {picked && <Badge tone="pass">In tray</Badge>}
                    </div>
                  </DragItem>
                );
              })}
            </div>
          </Card>

          <Card
            title="ESD Workbench Tray"
            actions={ohs.penalties > 0 ? <Badge tone="fault">Safety Penalties: {ohs.penalties}</Badge> : <Badge tone="pass">0 Penalties</Badge>}
          >
            <DropTarget
              accepts={["tool"]}
              onDrop={(item) => patch((c) => ({ ...c, tray: c.tray.includes(item.id) ? c.tray : [...c.tray, item.id] }))}
              className="min-h-40 rounded-md border-2 border-dashed border-line bg-canvas p-3"
              label="Workbench drop zone"
            >
              {ohs.tray.length === 0 ? (
                <div className="py-10 text-center text-xs text-muted">Drop or tap-place required PPE & tools here</div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {ohs.tray.map((id) => {
                    const t = TOOLS.find((x) => x.id === id)!;
                    return (
                      <button
                        key={id}
                        onClick={() => patch((c) => ({ ...c, tray: c.tray.filter((x) => x !== id), strapClipped: id === "wrist-strap" ? false : c.strapClipped }))}
                        className={cx("rounded border px-2.5 py-1 text-xs font-medium", t.required ? "border-blue-200 bg-accent-soft text-accent" : "border-red-200 bg-fault-soft text-fault")}
                      >
                        {t.name} ×
                      </button>
                    );
                  })}
                </div>
              )}
            </DropTarget>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-md border border-line bg-white p-2.5 text-xs">
              <div className="flex items-center gap-2">
                <ShieldCheck size={16} className={ohs.strapClipped ? "text-pass" : "text-muted"} />
                <span>ESD Wrist Strap Grounding Clip: <b>{ohs.strapClipped ? "Clipped to Chassis" : "Unclipped"}</b></span>
              </div>
              <Button
                size="sm"
                variant={ohs.strapClipped ? "success" : "secondary"}
                disabled={!ohs.tray.includes("wrist-strap")}
                onClick={() => patch((c) => ({ ...c, strapClipped: !c.strapClipped }))}
              >
                {ohs.strapClipped ? "Grounded" : "Clip to Chassis"}
              </Button>
            </div>

            <div className="mt-3 flex justify-end gap-2">
              <Button variant="secondary" size="sm" onClick={() => lab.update((d) => { delete d.scratch["coc1.ohs"]; })}>Reset</Button>
              <Button size="sm" onClick={verifyOhs}>Verify OHS & Continue</Button>
            </div>
          </Card>
        </div>
      </div>
    </DragTapProvider>
  );
}

// ─── Station 2: Full Hardware Assembly & Disassembly ────────────────────────
const FP_PINS: FrontPanelPin[] = ["PWR_SW", "RESET_SW", "HDD_LED", "POWER_LED+", "POWER_LED-"];

const PARTS = [
  { id: "cpu", type: "cpu", label: "Intel Core i5 LGA1700 CPU" },
  { id: "paste", type: "paste", label: "Thermal Paste (Pea Dot)" },
  { id: "heatsink", type: "heatsink", label: "CPU Heatsink + PWM Fan" },
  { id: "ram", type: "ram", label: "DDR4 8GB Module (place in A2 & B2)" },
  { id: "cmos", type: "cmos", label: "CR2032 3V Lithium Battery" },
  { id: "gpu", type: "gpu", label: "PCIe x16 Graphics Card" },
  { id: "nic", type: "nic", label: "PCIe x1 Gigabit NIC" },
  { id: "ssd", type: "ssd", label: "480GB 2.5\" SATA SSD" },
  { id: "atx24", type: "atx24", label: "24-Pin ATX Main Power" },
  { id: "cpu8pin", type: "cpu8pin", label: "8-Pin EPS 12V CPU Power" },
  { id: "sata", type: "sata", label: "SATA Data + SATA Power Cables" },
];

export function AssemblyStation({ a }: { a: AssessmentApi }) {
  const lab = useLab();
  const hw = lab.hardware;
  const ohs = useOhsState();
  const toast = useToast();
  const [cpuAngle, setCpuAngle] = useState<0 | 90 | 180 | 270>(90); // 0 = aligned with pin-1 triangle
  const [mode, setMode] = useState<"assemble" | "disassemble">("assemble");
  const [disStep, setDisStep] = useState(0);
  const [bootOut, setBootOut] = useState<ReturnType<typeof simulateBoot> | null>(null);

  const checkEsd = () => {
    if (!ohs.strapClipped) {
      lab.update((d) => {
        const cur = (d.scratch["coc1.ohs"] as OhsScratch | undefined) ?? { tray: [], strapClipped: false, penalties: 0 };
        d.scratch["coc1.ohs"] = { ...cur, penalties: cur.penalties + 1 };
      });
      a.logStep("coc1.ohs.ppe", false, { reason: "Touched motherboard without ESD strap" });
      toast({ tone: "fault", title: "ESD Safety Penalty!", body: "Anti-static wrist strap is not clipped! Go to OHS tab to ground yourself." });
    }
  };

  const placeCpu = () => {
    checkEsd();
    const aligned = cpuAngle === 0;
    lab.update((d) => { d.hardware.cpu = true; d.hardware.cpuAligned = aligned; });
    a.logStep("coc1.asm.cpu", aligned, { angle: cpuAngle });
    toast(aligned ? { tone: "pass", title: "CPU seated (Pin-1 triangle aligned)" } : { tone: "fault", title: "Pin-1 triangle misaligned!", body: "Rotate CPU to 0° (bottom-left golden triangle) and reinstall to avoid bent pins." });
  };

  const placePaste = () => {
    checkEsd();
    if (!hw.cpu || !hw.cpuAligned) return toast({ tone: "warn", title: "Install & align CPU first" });
    lab.update((d) => { d.hardware.thermalPaste = true; });
    a.logStep("coc1.asm.paste", true);
  };

  const placeCooler = () => {
    checkEsd();
    if (!hw.thermalPaste) {
      a.logStep("coc1.asm.cooler", false, { reason: "Mounted cooler without thermal paste" });
      return toast({ tone: "fault", title: "Missing thermal paste!", body: "Apply thermal compound on the CPU IHS before mounting the heatsink." });
    }
    lab.update((d) => { d.hardware.heatsink = true; d.hardware.cpuFanConnected = true; });
    a.logStep("coc1.asm.cooler", true);
  };

  const placeRam = (slot: 0 | 1 | 2 | 3) => {
    checkEsd();
    lab.update((d) => {
      d.hardware.ram[slot] = true;
      d.hardware.ramSeated[slot] = true;
    });
    const next = [...hw.ram];
    next[slot] = true;
    if (next[1] && next[3]) {
      a.logStep("coc1.asm.ram", true, { slots: "A2+B2 dual-channel" });
      toast({ tone: "pass", title: "Dual-channel RAM locked in DIMM_A2 & DIMM_B2" });
    }
  };

  const placeFp = (headerPin: FrontPanelPin, cablePin: FrontPanelPin) => {
    checkEsd();
    lab.update((d) => { d.hardware.frontPanel[headerPin] = cablePin; });
    const next = { ...hw.frontPanel, [headerPin]: cablePin };
    if (FP_PINS.every((p) => next[p] === p)) {
      a.logStep("coc1.asm.frontpanel", true);
      toast({ tone: "pass", title: "All 5 front-panel headers wired accurately" });
    } else if (headerPin !== cablePin) {
      toast({ tone: "warn", title: `Mismatch on ${headerPin}`, body: `Connected ${cablePin} onto ${headerPin} header.` });
    }
  };

  // Strict reverse disassembly order
  const DIS_ORDER: { label: string; act: () => void }[] = [
    { label: "1. Disconnect ATX 24-pin & 8-pin EPS Power", act: () => lab.update((d) => { d.hardware.atx24 = false; d.hardware.cpu8pin = false; }) },
    { label: "2. Unplug SATA Cables & Front-Panel Headers", act: () => lab.update((d) => { d.hardware.sataData = false; d.hardware.sataPower = false; d.hardware.frontPanel = {}; }) },
    { label: "3. Remove PCIe Expansion Cards (GPU/NIC) & SSD", act: () => lab.update((d) => { d.hardware.gpu = false; d.hardware.nicCard = false; d.hardware.storageMounted = false; }) },
    { label: "4. Release latches & remove RAM + CMOS battery", act: () => lab.update((d) => { d.hardware.ram = [false, false, false, false]; d.hardware.ramSeated = [false, false, false, false]; d.hardware.cmosBattery = false; }) },
    { label: "5. Unplug CPU_FAN, dismount Heatsink & lift CPU", act: () => lab.update((d) => { d.hardware.cpuFanConnected = false; d.hardware.heatsink = false; d.hardware.thermalPaste = false; d.hardware.cpu = false; }) },
  ];

  const runDisStep = (idx: number) => {
    checkEsd();
    if (idx !== disStep) {
      a.logStep("coc1.asm.disassembly", false, { wrongStep: idx, expected: disStep });
      return toast({ tone: "fault", title: "Wrong disassembly order!", body: `Safety rule: complete step ${disStep + 1} first (disconnect power before components).` });
    }
    DIS_ORDER[idx].act();
    const next = idx + 1;
    setDisStep(next);
    if (next === DIS_ORDER.length) {
      a.logStep("coc1.asm.disassembly", true);
      toast({ tone: "pass", title: "Safe reverse-order disassembly completed!" });
    }
  };

  const fpOk = FP_PINS.every((p) => hw.frontPanel[p] === p);

  return (
    <DragTapProvider>
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <DragTapHint className="flex-1" />
          <div className="flex gap-2">
            <Button size="sm" variant={mode === "assemble" ? "primary" : "secondary"} onClick={() => setMode("assemble")}>Assembly Mode</Button>
            <Button size="sm" variant={mode === "disassemble" ? "primary" : "secondary"} onClick={() => { setMode("disassemble"); setDisStep(0); }}>Disassembly Drill</Button>
            <Button size="sm" variant="dark" onClick={() => setBootOut(simulateBoot(hw, lab.bios, lab.usb, lab.disk, { usbInserted: lab.usb.created }))}><Power size={14} /> Power-On POST Test</Button>
          </div>
        </div>

        {!ohs.strapClipped && (
          <div className="flex items-center gap-2 rounded-md border border-amber-200 bg-warn-soft px-3 py-2 text-xs text-amber-800">
            <AlertTriangle size={14} /> ESD Wrist Strap is NOT clipped. Touching components will trigger an OHS safety penalty!
          </div>
        )}

        {mode === "disassemble" ? (
          <Card title="Safe System Disassembly Procedure (Reverse Order)" subtitle="Click steps in exact safety sequence — power cables MUST come off before boards/chips.">
            <div className="grid gap-2 sm:grid-cols-2">
              {DIS_ORDER.map((s, i) => (
                <Button key={s.label} variant={i < disStep ? "success" : "secondary"} disabled={i < disStep} onClick={() => runDisStep(i)} className="justify-start text-left">
                  <Wrench size={14} /> {s.label}
                </Button>
              ))}
            </div>
          </Card>
        ) : (
          <div className="grid gap-4 xl:grid-cols-[310px_1fr]">
            {/* Parts & Cables Tray */}
            <Card title="Parts & Front-Panel Leads" subtitle="Drag onto motherboard or tap → tap target">
              <div className="mb-2 flex items-center justify-between rounded border border-line bg-canvas px-2.5 py-1.5 text-xs">
                <span>CPU Orientation: <Mono>{cpuAngle}°</Mono> {cpuAngle === 0 ? "▲ Aligned" : " Rotate to 0°▲"}</span>
                <Button size="sm" variant="secondary" onClick={() => setCpuAngle(((cpuAngle + 90) % 360) as 0 | 90 | 180 | 270)}><RotateCw size={12} /> Rotate</Button>
              </div>
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 xl:grid-cols-1">
                {PARTS.map((p) => (
                  <DragItem key={p.id} id={p.id} type={p.type} className="rounded border border-line bg-canvas px-2.5 py-1.5 text-xs font-medium hover:border-accent">
                    {p.label}
                  </DragItem>
                ))}
              </div>
              <div className="mt-3 border-t border-line pt-2">
                <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted">Case Front-Panel Leads (F_PANEL)</div>
                <div className="flex flex-wrap gap-1.5">
                  {FP_PINS.map((pin) => (
                    <DragItem key={pin} id={pin} type="fpanel" data={pin} className="rounded border border-slate-700 bg-ink px-2 py-1 font-mono text-[11px] text-white">
                      {pin}
                    </DragItem>
                  ))}
                </div>
              </div>
            </Card>

            {/* Interactive Motherboard + Drive Bay Blueprint */}
            <Card
              title="ATX Motherboard & Chassis Layout (LGA1700)"
              actions={<Button size="sm" variant="secondary" onClick={() => { lab.resetSection("hardware"); setBootOut(null); }}>Clear Board</Button>}
            >
              <div className="grid-bg-dark rounded-lg border border-slate-800 p-3 text-xs text-slate-100">
                <div className="grid gap-3 md:grid-cols-3">
                  {/* CPU + EPS 8-Pin */}
                  <div className="space-y-2.5">
                    <DropTarget
                      accepts={["cpu8pin"]}
                      onDrop={() => { checkEsd(); lab.update((d) => { d.hardware.cpu8pin = true; }); if (hw.atx24) a.logStep("coc1.asm.power", true); }}
                      className={cx("rounded border p-2 font-mono", hw.cpu8pin ? "border-emerald-500 bg-emerald-500/15" : "border-slate-700 bg-ink-2")}
                    >
                      <div className="text-[10px] text-slate-400">ATX_12V (4/8-Pin EPS CPU)</div>
                      <div>{hw.cpu8pin ? "✓ 8-Pin Connected" : "Drop 8-Pin Power"}</div>
                    </DropTarget>

                    <DropTarget
                      accepts={["cpu", "paste", "heatsink"]}
                      onDrop={(item) => {
                        if (item.type === "cpu") placeCpu();
                        if (item.type === "paste") placePaste();
                        if (item.type === "heatsink") placeCooler();
                      }}
                      className={cx("relative rounded-md border-2 p-3", hw.heatsink ? "border-emerald-500 bg-emerald-500/15" : hw.cpu && !hw.cpuAligned ? "border-fault bg-red-500/20" : hw.cpu ? "border-blue-400 bg-blue-500/15" : "border-slate-600 bg-ink-2")}
                    >
                      <div className="flex items-center justify-between font-mono text-[10px] text-slate-400">
                        <span>SOCKET LGA1700</span>
                        <span>CPU_FAN: {hw.cpuFanConnected ? "OK" : "—"}</span>
                      </div>
                      <div className="my-3 text-center font-semibold">
                        {hw.heatsink ? "✓ Heatsink & PWM Fan Mounted" : hw.thermalPaste ? "✓ CPU + Pea Thermal Paste (Drop Cooler)" : hw.cpu ? (hw.cpuAligned ? "✓ CPU Aligned (Drop Paste)" : "⚠ CPU Misaligned!") : "Drop LGA1700 CPU"}
                      </div>
                      <div className="font-mono text-[10px] text-amber-300">▲ Pin-1 Triangle (0°)</div>
                    </DropTarget>

                    <DropTarget
                      accepts={["cmos"]}
                      onDrop={() => { checkEsd(); lab.update((d) => { d.hardware.cmosBattery = true; d.hardware.cmosVoltage = 3.0; }); a.logStep("coc1.asm.cmos", true); }}
                      className={cx("rounded border p-2 font-mono", hw.cmosBattery ? "border-emerald-500 bg-emerald-500/15" : "border-slate-700 bg-ink-2")}
                    >
                      BAT1 CR2032: {hw.cmosBattery ? `✓ ${hw.cmosVoltage.toFixed(1)}V` : "Empty Socket"}
                    </DropTarget>
                  </div>

                  {/* Dual-Channel DIMM Slots + PCIe */}
                  <div className="space-y-2.5">
                    <div className="rounded border border-slate-700 bg-ink-2 p-2">
                      <div className="mb-1.5 font-mono text-[10px] text-slate-400">DDR4 DIMM SLOTS (Dual-Channel: A2 + B2)</div>
                      <div className="grid grid-cols-4 gap-1.5">
                        {(["A1", "A2*", "B1", "B2*"] as const).map((lbl, idx) => (
                          <DropTarget
                            key={lbl}
                            accepts={["ram"]}
                            onDrop={() => placeRam(idx as 0 | 1 | 2 | 3)}
                            className={cx("flex h-24 flex-col items-center justify-between rounded border p-1 font-mono text-[10px]", hw.ram[idx] ? "border-emerald-500 bg-emerald-500/20 text-emerald-200" : "border-slate-600 bg-ink")}
                          >
                            <span>{lbl}</span>
                            <span>{hw.ram[idx] ? "8GB" : "—"}</span>
                            {hw.ram[idx] && <button onClick={(e) => { e.stopPropagation(); lab.update((d) => { d.hardware.ram[idx] = false; d.hardware.ramSeated[idx] = false; }); }} className="text-[9px] text-red-300">eject</button>}
                          </DropTarget>
                        ))}
                      </div>
                    </div>

                    <DropTarget
                      accepts={["gpu"]}
                      onDrop={() => { checkEsd(); lab.update((d) => { d.hardware.gpu = true; }); a.logStep("coc1.asm.expansion", true); }}
                      className={cx("rounded border p-2 font-mono", hw.gpu ? "border-emerald-500 bg-emerald-500/15" : "border-slate-700 bg-ink-2")}
                    >
                      PCIEX16_1: {hw.gpu ? "✓ GTX 1650 Seated" : "Drop GPU Card"}
                    </DropTarget>

                    <DropTarget
                      accepts={["nic"]}
                      onDrop={() => { checkEsd(); lab.update((d) => { d.hardware.nicCard = true; }); a.logStep("coc1.asm.expansion", true); }}
                      className={cx("rounded border p-2 font-mono", hw.nicCard ? "border-emerald-500 bg-emerald-500/15" : "border-slate-700 bg-ink-2")}
                    >
                      PCIEX1_1: {hw.nicCard ? "✓ Gigabit NIC Seated" : "Drop PCIe x1 NIC (opt)"}
                    </DropTarget>
                  </div>

                  {/* ATX 24-Pin + Storage + F_PANEL Pinout */}
                  <div className="space-y-2.5">
                    <DropTarget
                      accepts={["atx24"]}
                      onDrop={() => { checkEsd(); lab.update((d) => { d.hardware.atx24 = true; }); if (hw.cpu8pin) a.logStep("coc1.asm.power", true); }}
                      className={cx("rounded border p-2 font-mono", hw.atx24 ? "border-emerald-500 bg-emerald-500/15" : "border-slate-700 bg-ink-2")}
                    >
                      ATX_PWR (24-Pin): {hw.atx24 ? "✓ Latched" : "Drop 24-Pin Power"}
                    </DropTarget>

                    <DropTarget
                      accepts={["ssd", "sata"]}
                      onDrop={(item) => {
                        checkEsd();
                        if (item.type === "ssd") lab.update((d) => { d.hardware.storageMounted = true; });
                        if (item.type === "sata") {
                          lab.update((d) => { d.hardware.storageMounted = true; d.hardware.sataData = true; d.hardware.sataPower = true; });
                          a.logStep("coc1.asm.sata", true);
                        }
                      }}
                      className={cx("rounded border p-2 font-mono", hw.sataData && hw.sataPower && hw.storageMounted ? "border-emerald-500 bg-emerald-500/15" : "border-slate-700 bg-ink-2")}
                    >
                      <div className="text-[10px] text-slate-400">SATA6G_1 & 2.5&quot; BAY</div>
                      <div>SSD: {hw.storageMounted ? "✓ Mounted" : "Drop SSD"}</div>
                      <div>Cables: {hw.sataData && hw.sataPower ? "✓ Data + Power" : "Drop SATA Cables"}</div>
                    </DropTarget>

                    <div className="rounded border border-slate-700 bg-ink-2 p-2">
                      <div className="mb-1 flex items-center justify-between font-mono text-[10px] text-slate-400">
                        <span>F_PANEL HEADER PINOUT</span>
                        {fpOk && <CheckCircle2 size={12} className="text-pass" />}
                      </div>
                      <div className="grid grid-cols-1 gap-1">
                        {FP_PINS.map((pin) => {
                          const conn = hw.frontPanel[pin];
                          const ok = conn === pin;
                          return (
                            <DropTarget
                              key={pin}
                              accepts={["fpanel"]}
                              onDrop={(item) => placeFp(pin, (item.data as FrontPanelPin) ?? (item.id as FrontPanelPin))}
                              className={cx("flex items-center justify-between rounded border px-2 py-1 font-mono text-[10px]", ok ? "border-emerald-500 bg-emerald-500/20" : conn ? "border-fault bg-red-500/20" : "border-slate-600 bg-ink")}
                            >
                              <span>[{pin}]</span>
                              <span>{conn ? (ok ? `✓ ${conn}` : `✗ ${conn}`) : "open"}</span>
                            </DropTarget>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {bootOut && (
                <div className="mt-3 rounded-lg border border-slate-800 bg-black p-3 font-mono text-xs text-slate-200">
                  <div className="mb-1 flex items-center justify-between border-b border-slate-800 pb-1">
                    <span className="text-blue-400">POST Monitor — {bootOut.title}</span>
                    <span>Speaker: {bootOut.beep ?? "Silent"} · Fans: {bootOut.fansSpin ? "Spinning" : "Off"}</span>
                  </div>
                  {bootOut.screen.map((l, i) => <div key={i}>{l || "\u00a0"}</div>)}
                </div>
              )}
            </Card>
          </div>
        )}
      </div>
    </DragTapProvider>
  );
}
