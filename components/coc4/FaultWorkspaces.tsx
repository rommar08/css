"use client";
// COC 4 Repair Workspaces: Hardware/Boot Diagnostic Bench + RJ45 Re-crimp & Tester
import { useState } from "react";
import { Power, ShieldCheck, Gauge, Wrench, Scissors, Hammer } from "lucide-react";
import { useLab } from "@/lib/store/lab";
import { simulateBoot } from "@/lib/sim/boot";
import type { WireColor } from "@/lib/sim/types";
import { T568B, WireChip, evaluateCablePins } from "@/components/coc2/CablingLabs";
import { DragItem, DragTapHint, DragTapProvider, DropTarget } from "@/components/ui/DragTap";
import { Badge, Button, Card, Mono, cx } from "@/components/ui";
import { useToast } from "@/components/ui/Toast";

export function HardwareRepairBench() {
  const lab = useLab();
  const hw = lab.hardware;
  const bios = lab.bios;
  const toast = useToast();
  const [esdOn, setEsdOn] = useState(false);
  const [vReading, setVReading] = useState<string | null>(null);

  const boot = simulateBoot(hw, bios, lab.usb, lab.disk);

  const guardPowerAndEsd = () => {
    if (hw.powered) {
      toast({ tone: "fault", title: "Safety Violation: Unplug PSU / Power OFF first!" });
      return false;
    }
    if (!esdOn) {
      toast({ tone: "warn", title: "Clip your ESD wrist strap before touching internal parts!" });
    }
    return true;
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
      <Card
        title="Hardware & Firmware Troubleshooting Workbench"
        actions={
          <div className="flex gap-2">
            <Button size="sm" variant={esdOn ? "success" : "secondary"} onClick={() => setEsdOn(!esdOn)}>
              <ShieldCheck size={13} /> ESD Strap: {esdOn ? "Clipped" : "Off"}
            </Button>
            <Button size="sm" variant={hw.powered ? "danger" : "dark"} onClick={() => lab.update((d) => { d.hardware.powered = !d.hardware.powered; })}>
              <Power size={13} /> {hw.powered ? "Power OFF" : "Power ON & POST"}
            </Button>
          </div>
        }
      >
        <div className="grid gap-2.5 text-xs sm:grid-cols-2">
          <div className="rounded border border-line bg-canvas p-3">
            <div className="font-semibold">DIMM Slots & Memory</div>
            <div className="mt-1 text-muted">Dust: <b>{hw.dimmDusty ? "Dusty / Oxidized" : "Clean"}</b> · Latches: <b>{hw.ramSeated[1] && hw.ramSeated[3] ? "Clicked" : "Unseated"}</b></div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <Button size="sm" variant="secondary" onClick={() => guardPowerAndEsd() && lab.update((d) => { d.hardware.dimmDusty = false; })}>Clean Contacts & Slot</Button>
              <Button size="sm" onClick={() => guardPowerAndEsd() && lab.update((d) => { d.hardware.ram = [false, true, false, true]; d.hardware.ramSeated = [false, true, false, true]; })}>Reseat RAM (A2+B2)</Button>
            </div>
          </div>

          <div className="rounded border border-line bg-canvas p-3">
            <div className="font-semibold">CPU Power & Thermal Assembly</div>
            <div className="mt-1 text-muted">8-Pin EPS: <b>{hw.cpu8pin ? "Connected" : "Loose/Unplugged"}</b> · Paste: <b>{hw.thermalPaste ? "Applied" : "Dry/Missing"}</b></div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <Button size="sm" onClick={() => guardPowerAndEsd() && lab.update((d) => { d.hardware.cpu8pin = true; })}>Reconnect 8-Pin EPS</Button>
              <Button size="sm" variant="secondary" onClick={() => guardPowerAndEsd() && lab.update((d) => { d.hardware.thermalPaste = true; d.hardware.heatsink = true; d.hardware.cpuFanConnected = true; })}>Re-paste & Seat Cooler</Button>
            </div>
          </div>

          <div className="rounded border border-line bg-canvas p-3">
            <div className="font-semibold">CMOS CR2032 Battery</div>
            <div className="mt-1 text-muted">Multimeter: <Mono>{vReading ?? "Not probed"}</Mono></div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <Button size="sm" variant="secondary" onClick={() => setVReading(`${hw.cmosVoltage.toFixed(2)} V DC`)}><Gauge size={13} /> Probe Voltage</Button>
              <Button size="sm" onClick={() => guardPowerAndEsd() && lab.update((d) => { d.hardware.cmosBattery = true; d.hardware.cmosVoltage = 3.05; setVReading("3.05 V DC"); })}>Replace CR2032 (3.0V)</Button>
            </div>
          </div>

          <div className="rounded border border-line bg-canvas p-3">
            <div className="font-semibold">Storage & SATA Cables</div>
            <div className="mt-1 text-muted">SATA Data: <b>{hw.sataData ? "Connected" : "Disconnected"}</b> · Power: <b>{hw.sataPower ? "OK" : "Loose"}</b></div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <Button size="sm" onClick={() => guardPowerAndEsd() && lab.update((d) => { d.hardware.sataData = true; d.hardware.sataPower = true; d.hardware.storageMounted = true; })}><Wrench size={13} /> Reconnect SATA Data & Power</Button>
            </div>
          </div>
        </div>

        {/* Quick BIOS Setup for CMOS / Boot Order repairs */}
        <div className="mt-3 rounded border border-slate-700 bg-ink p-3 font-mono text-xs text-slate-100">
          <div className="mb-2 flex items-center justify-between">
            <span className="font-semibold text-blue-300">UEFI BIOS Quick Setup (DEL / F2)</span>
            <Badge tone={bios.saved ? "pass" : "warn"}>{bios.saved ? "CMOS Saved" : "Unsaved / Reset"}</Badge>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-1.5">
              Date:
              <input type="date" value={bios.date} onChange={(e) => lab.update((d) => { d.bios.date = e.target.value; d.bios.dateCorrect = e.target.value >= "2025-01-01"; })} className="rounded border border-slate-600 bg-ink-2 px-2 py-0.5 text-white" />
            </label>
            <span>Boot #1: <b className="text-blue-300">{bios.bootOrder[0]}</b></span>
            <Button size="sm" variant="secondary" onClick={() => lab.update((d) => { d.bios.bootOrder = ["SSD", "USB", "DVD", "Network"]; })}>Set SSD Boot #1</Button>
            <Button size="sm" onClick={() => { lab.update((d) => { d.bios.sataMode = "AHCI"; d.bios.dateCorrect = d.bios.date >= "2025-01-01"; d.bios.saved = true; }); toast({ tone: "pass", title: "BIOS F10 Saved & Reset" }); }}>F10 Save & Exit</Button>
          </div>
        </div>
      </Card>

      <Card title="Live POST Monitor & Buzzer">
        <div className="rounded-lg border border-slate-800 bg-black p-4 font-mono text-xs text-slate-200">
          <div className="mb-2 flex items-center justify-between border-b border-slate-800 pb-1.5 text-[11px]">
            <span className={boot.stage === "os" ? "text-pass" : "text-warn"}>{boot.title}</span>
            <span>Beep: {boot.beep ?? "None"}</span>
          </div>
          <div className="min-h-32 space-y-1">
            {boot.screen.map((l, i) => <div key={i}>{l || "\u00a0"}</div>)}
          </div>
        </div>
      </Card>
    </div>
  );
}

// ─── Cable Fault Re-Termination & Tester Workspace ──────────────────────────
export function CableRepairWorkspace() {
  const lab = useLab();
  const toast = useToast();
  const [slots, setSlots] = useState<(WireColor | null)[]>(lab.cable.endB ?? [...T568B]);
  const map = evaluateCablePins(lab.cable.endA, lab.cable.endB, lab.cable.openPins);

  const cutAndStrip = () => {
    setSlots(Array(8).fill(null));
    lab.update((d) => { d.cable.endB = null; d.cable.crimpedB = false; d.cable.openPins = []; });
  };

  const recrimp = () => {
    if (slots.some((s) => !s)) return toast({ tone: "warn", title: "Align all 8 wires in T568B order before crimping" });
    lab.update((d) => {
      d.cable.endA = [...T568B];
      d.cable.crimpedA = true;
      d.cable.endB = slots as WireColor[];
      d.cable.crimpedB = true;
      d.cable.openPins = [];
    });
    toast({ tone: "info", title: "RJ45 End B re-crimped — check LED sequence below" });
  };

  return (
    <DragTapProvider>
      <div className="space-y-3">
        <DragTapHint />
        <Card
          title="Faulty Patch Cable — Cut, Re-align T568B & Re-Crimp End B"
          actions={<Button size="sm" variant="secondary" onClick={cutAndStrip}><Scissors size={13} /> Cut Faulty Plug & Re-strip</Button>}
        >
          <div className="mb-3 flex flex-wrap gap-1.5">
            {T568B.map((c) => (
              <DragItem key={c} id={c} type="c4wire" data={c} className="rounded border border-line bg-canvas p-1">
                <WireChip color={c} />
              </DragItem>
            ))}
          </div>
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
            {slots.map((c, i) => (
              <DropTarget
                key={i}
                accepts={["c4wire"]}
                onDrop={(it) => {
                  const col = it.data as WireColor;
                  const next = slots.map((x) => (x === col ? null : x));
                  next[i] = col;
                  setSlots(next);
                }}
                className="flex h-24 flex-col items-center justify-between rounded border-2 border-line bg-canvas p-2"
              >
                <span className="font-mono text-xs font-bold">Pin {i + 1}</span>
                {c ? <WireChip color={c} /> : <span className="text-[10px] text-muted">empty</span>}
              </DropTarget>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs">
              LAN Tester Sequence: <Mono className="font-semibold">{map ? map.map((m) => m.remotePin ?? "OPEN").join(" - ") : "Not crimped"}</Mono>
            </div>
            <Button size="sm" onClick={recrimp}><Hammer size={13} /> Re-Crimp RJ45 & Test</Button>
          </div>
        </Card>
      </div>
    </DragTapProvider>
  );
}
