"use client";
// COC 1 Stations 3–6: Rufus Bootable USB, BIOS/UEFI Setup (Keyboard + Touch), OS Install & Partitioning, Drivers & Software
import { useEffect, useState } from "react";
import { Usb, HardDrive, AlertTriangle, CheckCircle2, ArrowUp, ArrowDown, Package } from "lucide-react";
import { useLab } from "@/lib/store/lab";
import { simulateBoot, usbMatchesFirmware } from "@/lib/sim/boot";
import type { DriverKey, Partition } from "@/lib/sim/types";
import type { AssessmentApi } from "@/lib/assessment";
import { Badge, Button, Card, Input, Label, Mono, Select, cx } from "@/components/ui";
import { useToast } from "@/components/ui/Toast";

// ─── Station 3: Rufus Bootable USB ──────────────────────────────────────────
const ISOS = ["Win11_23H2_English_x64.iso", "Win10_22H2_English_x64.iso", "Windows_Server_2022_x64.iso"];

export function RufusStation({ a }: { a: AssessmentApi }) {
  const lab = useLab();
  const toast = useToast();
  const [iso, setIso] = useState(lab.usb.iso ?? ISOS[0]);
  const [scheme, setScheme] = useState<"GPT" | "MBR">(lab.usb.scheme ?? "GPT");
  const [fs, setFs] = useState<"NTFS" | "FAT32">(lab.usb.fileSystem ?? "NTFS");
  const [pct, setPct] = useState(lab.usb.created ? 100 : 0);
  const [running, setRunning] = useState(false);
  const target = scheme === "GPT" ? "UEFI (non CSM)" : "BIOS or UEFI-CSM";

  const start = () => {
    setRunning(true);
    setPct(15);
    const t = setInterval(() => {
      setPct((p) => {
        if (p >= 100) {
          clearInterval(t);
          setRunning(false);
          const media = { created: true, iso, scheme, target: target as "UEFI (non CSM)" | "BIOS or UEFI-CSM", fileSystem: fs };
          lab.update((d) => { d.usb = media; });
          const ok = usbMatchesFirmware(media, lab.bios);
          a.logStep("coc1.usb.rufus", ok, { iso, scheme, target, biosMode: lab.bios.bootMode });
          toast(ok ? { tone: "pass", title: "Rufus: READY", body: `${scheme} / ${target} matches BIOS (${lab.bios.bootMode}).` } : { tone: "warn", title: "Partition scheme mismatch!", body: `USB is ${scheme} but BIOS is set to ${lab.bios.bootMode}. Align them in Rufus or BIOS.` });
          return 100;
        }
        return p + 25;
      });
    }, 300);
  };

  return (
    <div className="mx-auto max-w-xl">
      <Card title="Rufus 4.5 — Drive Properties" subtitle={`Current Firmware Boot Mode: ${lab.bios.bootMode} (match Partition Scheme!)`}>
        <div className="space-y-3 text-xs">
          <div><Label required>Device</Label><Input value="SanDisk Ultra USB 3.0 (32 GB) [E:]" disabled mono /></div>
          <div>
            <Label required>Boot selection (ISO Image)</Label>
            <Select value={iso} onChange={(e) => setIso(e.target.value)}>{ISOS.map((i) => <option key={i}>{i}</option>)}</Select>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label required>Partition scheme</Label>
              <Select value={scheme} onChange={(e) => setScheme(e.target.value as "GPT" | "MBR")}>
                <option value="GPT">GPT</option>
                <option value="MBR">MBR</option>
              </Select>
            </div>
            <div>
              <Label required>Target system</Label>
              <Input value={target} disabled mono />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label required>File system</Label>
              <Select value={fs} onChange={(e) => setFs(e.target.value as "NTFS" | "FAT32")}>
                <option value="NTFS">NTFS</option>
                <option value="FAT32">FAT32 (Default)</option>
              </Select>
            </div>
            <div><Label>Cluster size</Label><Input value="4096 bytes (Default)" disabled mono /></div>
          </div>

          <div className="rounded border border-line bg-canvas p-2">
            <div className="h-4 overflow-hidden rounded bg-slate-200">
              <div className="h-full bg-pass transition-all" style={{ width: `${pct}%` }} />
            </div>
            <div className="mt-1 text-center font-mono text-[11px]">{running ? `Copying ISO files… ${pct}%` : pct === 100 ? "READY" : "Idle"}</div>
          </div>

          <div className="flex justify-end gap-2">
            <Button onClick={start} loading={running}><Usb size={14} /> START (Format & Create USB)</Button>
          </div>
        </div>
      </Card>
    </div>
  );
}

// ─── Station 4: BIOS / UEFI Setup Utility ───────────────────────────────────
export function BiosStation({ a }: { a: AssessmentApi }) {
  const lab = useLab();
  const b = lab.bios;
  const toast = useToast();
  const [entered, setEntered] = useState(true);
  const [tab, setTab] = useState<"main" | "advanced" | "boot" | "exit">("advanced");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!entered && (e.key === "Delete" || e.key === "F2")) { e.preventDefault(); setEntered(true); }
      if (entered && e.key === "F10") { e.preventDefault(); saveExit(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entered, b]);

  const moveBoot = (idx: number, dir: -1 | 1) => {
    const j = idx + dir;
    if (j < 0 || j >= b.bootOrder.length) return;
    lab.update((d) => {
      const arr = [...d.bios.bootOrder];
      [arr[idx], arr[j]] = [arr[j], arr[idx]];
      d.bios.bootOrder = arr;
    });
  };

  const saveExit = () => {
    lab.update((d) => { d.bios.saved = true; d.bios.dateCorrect = true; });
    const ahciOk = b.sataMode === "AHCI";
    const usbFirst = b.bootOrder[0] === "USB";
    a.logStep("coc1.bios.ahci", ahciOk, { sataMode: b.sataMode });
    a.logStep("coc1.bios.boot", usbFirst, { bootOrder: b.bootOrder });
    a.logStep("coc1.bios.save", true);
    toast(ahciOk && usbFirst ? { tone: "pass", title: "BIOS Saved (F10): AHCI + USB #1" } : { tone: "warn", title: "BIOS Saved — check settings", body: `SATA=${b.sataMode} (need AHCI), Boot #1=${b.bootOrder[0]} (need USB).` });
  };

  if (!entered) {
    return (
      <div className="rounded-lg border border-slate-800 bg-black p-8 text-center font-mono text-sm text-slate-200">
        <div>American Megatrends Inc. — CSS NC II Virtual Firmware</div>
        <div className="mt-4 text-blue-400">Press <kbd className="border px-1.5">DEL</kbd> or <kbd className="border px-1.5">F2</kbd> to enter UEFI BIOS Setup</div>
        <Button className="mt-4" onClick={() => setEntered(true)}>Tap DEL / F2 (Enter Setup)</Button>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-lg border-2 border-slate-700 bg-ink font-mono text-xs text-slate-100">
      <div className="flex flex-wrap items-center justify-between border-b border-slate-700 bg-[#0B2545] px-3 py-2">
        <span className="font-semibold">Aptio Setup Utility — BIOS / UEFI Firmware</span>
        <div className="flex gap-1">
          {(["main", "advanced", "boot", "exit"] as const).map((t) => (
            <button key={t} onClick={() => setTab(t)} className={cx("rounded px-2.5 py-1 uppercase", tab === t ? "bg-white font-bold text-[#0B2545]" : "text-slate-200 hover:bg-white/10")}>{t}</button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 p-4 md:grid-cols-[1fr_240px]">
        <div className="space-y-3">
          {tab === "main" && (
            <>
              <div>BIOS Version: 2.22.1284 · Memory: {lab.hardware.ram.filter(Boolean).length * 8192} MB</div>
              <div className="flex items-center gap-2">
                <span>System Date:</span>
                <input type="date" value={b.date} onChange={(e) => lab.update((d) => { d.bios.date = e.target.value; d.bios.dateCorrect = true; })} className="rounded border border-slate-600 bg-ink-2 px-2 py-1 text-white" />
              </div>
              <div>SATA Port 1: {lab.hardware.sataData && lab.hardware.storageMounted ? "480GB SATA SSD" : "[Not Detected]"}</div>
            </>
          )}

          {tab === "advanced" && (
            <div className="space-y-2">
              <div className="text-slate-400">PCH Storage Configuration</div>
              <div className="flex items-center justify-between rounded border border-slate-700 bg-ink-2 p-2.5">
                <span>SATA Mode Selection</span>
                <div className="flex gap-1">
                  {(["IDE", "AHCI", "RAID"] as const).map((m) => (
                    <button key={m} onClick={() => lab.update((d) => { d.bios.sataMode = m; })} className={cx("rounded px-2.5 py-1", b.sataMode === m ? "bg-accent text-white" : "bg-ink text-slate-300")}>{m}</button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === "boot" && (
            <div className="space-y-3">
              <div className="flex items-center justify-between rounded border border-slate-700 bg-ink-2 p-2.5">
                <span>Boot Mode Select</span>
                <div className="flex gap-1">
                  {(["UEFI", "Legacy"] as const).map((m) => (
                    <button key={m} onClick={() => lab.update((d) => { d.bios.bootMode = m; })} className={cx("rounded px-2.5 py-1", b.bootMode === m ? "bg-accent text-white" : "bg-ink text-slate-300")}>{m}</button>
                  ))}
                </div>
              </div>
              <div className="space-y-1">
                <div className="text-slate-400">Boot Option Priorities (Set #1 to USB for OS Install)</div>
                {b.bootOrder.map((dev, i) => (
                  <div key={dev} className="flex items-center justify-between rounded border border-slate-700 bg-ink-2 px-3 py-1.5">
                    <span>Boot Option #{i + 1}: <b className="text-blue-300">{dev}</b></span>
                    <div className="flex gap-1">
                      <button onClick={() => moveBoot(i, -1)} disabled={i === 0} className="rounded border border-slate-600 p-1 disabled:opacity-30"><ArrowUp size={12} /></button>
                      <button onClick={() => moveBoot(i, 1)} disabled={i === b.bootOrder.length - 1} className="rounded border border-slate-600 p-1 disabled:opacity-30"><ArrowDown size={12} /></button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === "exit" && (
            <div className="space-y-2">
              <Button onClick={saveExit}>Save Changes and Reset (F10)</Button>
              <Button variant="secondary" onClick={() => lab.resetSection("bios")}>Restore Defaults</Button>
            </div>
          )}
        </div>

        <div className="rounded border border-slate-700 bg-ink-2 p-3 text-[11px] text-slate-300">
          <div className="mb-2 font-semibold text-white">Touch / Key Controls</div>
          <div>DEL / F2 : Enter Setup</div>
          <div>↑ ↓ / Tap : Change Option</div>
          <div>F10 : Save & Exit</div>
          <Button size="sm" className="mt-3 w-full" onClick={saveExit}>F10 Save & Exit</Button>
          <Button size="sm" variant="secondary" className="mt-1.5 w-full" onClick={() => setEntered(false)}>POST Screen</Button>
        </div>
      </div>
    </div>
  );
}

// ─── Station 5: OS Installation & Custom Partitioning ───────────────────────
export function OsInstallStation({ a }: { a: AssessmentApi }) {
  const lab = useLab();
  const toast = useToast();
  const [edition, setEdition] = useState("Windows 11 Pro");
  const [cSize, setCSize] = useState("200");
  const [selIdx, setSelIdx] = useState<number | null>(null);
  const [installing, setInstalling] = useState(false);

  const boot = simulateBoot(lab.hardware, lab.bios, lab.usb, lab.disk, { usbInserted: true });
  const totalGb = lab.disk.sizeGb;
  const usedGb = lab.disk.partitions.reduce((s, p) => s + p.sizeGb, 0);
  const unalloc = Math.max(0, Math.round((totalGb - usedGb) * 10) / 10);

  const createPartition = () => {
    const req = Math.min(unalloc, Math.max(20, Number(cSize) || 200));
    if (unalloc < 1) return;
    lab.update((d) => {
      if (d.disk.partitions.length === 0) {
        d.disk.style = d.bios.bootMode === "UEFI" ? "GPT" : "MBR";
        const sysSize = 0.5;
        const cActual = Math.min(unalloc - sysSize, req);
        d.disk.partitions.push(
          { label: "System Reserved", letter: null, sizeGb: sysSize, fs: "FAT32", formatted: true, type: "System" },
          { label: "Primary (System)", letter: "C", sizeGb: Math.round(cActual * 10) / 10, fs: "NTFS", formatted: false, type: "Primary" },
        );
      } else {
        const nextLetter = d.disk.partitions.some((p) => p.letter === "C") ? "D" : "C";
        d.disk.partitions.push({
          label: nextLetter === "D" ? "Data" : "Primary",
          letter: nextLetter,
          sizeGb: Math.round(req * 10) / 10,
          fs: "RAW",
          formatted: false,
          type: "Primary",
        });
      }
    });
  };

  const formatPart = (idx: number) => {
    lab.update((d) => {
      const p = d.disk.partitions[idx];
      if (p) { p.fs = "NTFS"; p.formatted = true; }
    });
  };

  const installOs = () => {
    const parts: Partition[] = lab.disk.partitions;
    const hasSys = parts.some((p) => p.type === "System");
    const cPart = parts.find((p) => p.letter === "C");
    const dPart = parts.find((p) => p.letter === "D");
    const partOk = Boolean(hasSys && cPart && dPart && cPart.formatted && dPart.formatted);

    if (!cPart) return toast({ tone: "fault", title: "Create Primary C: partition first" });
    setInstalling(true);
    setTimeout(() => {
      setInstalling(false);
      lab.update((d) => {
        if (cPart) {
          const cp = d.disk.partitions.find((p) => p.letter === "C");
          if (cp) { cp.fs = "NTFS"; cp.formatted = true; }
        }
        d.disk.osInstalled = edition;
        d.disk.osInstalledOnLetter = "C";
        // Fresh OS install starts with unverified device drivers for Station 6
        d.machines.client.drivers = { chipset: "missing", display: "missing", network: "missing", audio: "missing" };
        // Switch boot #1 to SSD after OS installation
        d.bios.bootOrder = ["SSD", ...d.bios.bootOrder.filter((x) => x !== "SSD")];
      });
      a.logStep("coc1.os.partition", partOk, { partitions: parts.map((p) => `${p.label}(${p.letter ?? "-"}):${p.sizeGb}GB/${p.fs}`) });
      a.logStep("coc1.os.install", true, { edition });
      toast(partOk ? { tone: "pass", title: `${edition} Installed!`, body: "System Reserved + C: + D: formatted & verified. Proceed to Drivers & Software." } : { tone: "warn", title: "OS installed, but partitioning incomplete", body: "TESDA requires System Reserved + formatted C: (System) + formatted D: (Data)." });
    }, 1000);
  };

  return (
    <div className="space-y-3">
      {boot.stage !== "usb-installer" && !lab.disk.osInstalled && (
        <div className="flex items-start gap-2 rounded-md border border-amber-200 bg-warn-soft p-3 text-xs text-amber-900">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" />
          <div>
            <b>Pre-boot Notice ({boot.title}):</b> Hardware/USB/BIOS isn&apos;t currently booting into USB Setup (ensure PC is assembled, Rufus USB matches UEFI/Legacy, and USB is Boot #1 in BIOS). You can still practice partitioning below or fix the previous tabs first.
          </div>
        </div>
      )}

      <Card title="Windows Setup — Custom Install & Drive Partitioning" subtitle="Create System Reserved + Primary C: (OS) + Data D:, format both NTFS, then click Next to install.">
        <div className="space-y-3 text-xs">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label required>Operating System Edition</Label>
              <Select value={edition} onChange={(e) => setEdition(e.target.value)}>
                <option>Windows 11 Pro (x64)</option>
                <option>Windows 10 Pro (x64)</option>
                <option>Windows Server 2022 Standard (Desktop Experience)</option>
              </Select>
            </div>
            <div className="flex items-end gap-2">
              <div className="flex-1">
                <Label>New Partition Size (GB) — Free: {unalloc} GB</Label>
                <Input value={cSize} onChange={(e) => setCSize(e.target.value)} mono disabled={unalloc < 1} />
              </div>
              <Button variant="secondary" disabled={unalloc < 1} onClick={() => { createPartition(); setCSize(String(Math.max(0, Math.floor(unalloc - Number(cSize))))); }}>New</Button>
              <Button variant="secondary" onClick={() => { lab.resetSection("disk"); setSelIdx(null); }}>Delete All</Button>
            </div>
          </div>

          <div className="overflow-x-auto rounded border border-line">
            <table className="w-full text-left">
              <thead className="bg-canvas text-muted">
                <tr><th className="p-2">Name</th><th className="p-2">Size</th><th className="p-2">File System</th><th className="p-2">Type</th><th className="p-2" /></tr>
              </thead>
              <tbody>
                {lab.disk.partitions.map((p, i) => (
                  <tr key={i} onClick={() => setSelIdx(i)} className={cx("cursor-pointer border-t border-line", selIdx === i && "bg-accent-soft")}>
                    <td className="p-2 font-medium"><HardDrive size={13} className="mr-1.5 inline text-accent" />Drive 0: {p.label} {p.letter ? `(${p.letter}:)` : ""}</td>
                    <td className="p-2 font-mono">{p.sizeGb} GB</td>
                    <td className="p-2 font-mono">{p.formatted ? p.fs : <Badge tone="warn">Unformatted</Badge>}</td>
                    <td className="p-2">{p.type}</td>
                    <td className="p-2">{p.type === "Primary" && !p.formatted && <Button size="sm" variant="secondary" onClick={(e) => { e.stopPropagation(); formatPart(i); }}>Format NTFS</Button>}</td>
                  </tr>
                ))}
                {unalloc > 0 && (
                  <tr className="border-t border-line text-muted">
                    <td className="p-2">Drive 0 Unallocated Space</td><td className="p-2 font-mono">{unalloc} GB</td><td className="p-2">—</td><td className="p-2">Unallocated</td><td className="p-2" />
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between">
            <div>{lab.disk.osInstalled && <Badge tone="pass"><CheckCircle2 size={12} /> Installed: {lab.disk.osInstalled} on C:</Badge>}</div>
            <Button onClick={installOs} loading={installing}>Install Windows on Primary (C:)</Button>
          </div>
        </div>
      </Card>
    </div>
  );
}

// ─── Station 6: Device Manager Drivers & Essential Software ─────────────────
const DRIVERS: { k: DriverKey; label: string }[] = [
  { k: "chipset", label: "Intel 600 Series Chipset & SMBus Driver" },
  { k: "display", label: "NVIDIA GeForce Display Adapter Driver" },
  { k: "network", label: "Intel Gigabit Ethernet LAN Driver" },
  { k: "audio", label: "Realtek High Definition Audio Driver" },
];

const APPS = [
  { id: "7zip", cat: "archiver", name: "7-Zip 24.08 (File Archiver)", safe: true },
  { id: "acrobat", cat: "pdf", name: "Adobe Acrobat Reader (PDF Reader)", safe: true },
  { id: "defender", cat: "av", name: "Windows Security / Antivirus Definitions", safe: true },
  { id: "libreoffice", cat: "office", name: "LibreOffice / MS Office Productivity Suite", safe: true },
  { id: "cracked-kms", cat: "hazard", name: "Cracked Activator.exe (Malware Hazard)", safe: false },
];

export function DriversStation({ a }: { a: AssessmentApi }) {
  const lab = useLab();
  const toast = useToast();
  const drv = lab.machines.client.drivers;
  const sw = lab.machines.client.software;

  const installDriver = (k: DriverKey) => {
    lab.update((d) => { d.machines.client.drivers[k] = "ok"; });
    const next = { ...drv, [k]: "ok" };
    if ((Object.keys(next) as DriverKey[]).every((x) => next[x] === "ok")) {
      a.logStep("coc1.drv.devmgr", true);
      toast({ tone: "pass", title: "All 4 hardware drivers verified in Device Manager" });
    }
  };

  const toggleSw = (id: string) => {
    const next = sw.includes(id) ? sw.filter((x) => x !== id) : [...sw, id];
    lab.update((d) => { d.machines.client.software = next; });
    const reqOk = ["7zip", "acrobat", "defender", "libreoffice"].every((r) => next.includes(r));
    const hasMalware = next.includes("cracked-kms");
    if (hasMalware) {
      a.logStep("coc1.sw.install", false, { reason: "Installed pirated/malware executable" });
      toast({ tone: "fault", title: "Security Violation!", body: "Never install cracked activators on trainee/client systems." });
    } else if (reqOk) {
      a.logStep("coc1.sw.install", true, { installed: next });
      toast({ tone: "pass", title: "Essential software suite complete!" });
    }
  };

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card
        title="Device Manager — Driver Verification"
        actions={<Button size="sm" variant="secondary" onClick={() => lab.update((d) => { d.machines.client.drivers = { chipset: "missing", display: "missing", network: "missing", audio: "missing" }; })}>Simulate Fresh OS</Button>}
      >
        <div className="space-y-2 text-xs">
          {DRIVERS.map((d) => {
            const ok = drv[d.k] === "ok";
            return (
              <div key={d.k} className="flex items-center justify-between rounded border border-line p-2.5">
                <div className="flex items-center gap-2">
                  {ok ? <CheckCircle2 size={15} className="text-pass" /> : <AlertTriangle size={15} className="text-warn" />}
                  <div>
                    <div className="font-medium">{d.label}</div>
                    <div className="text-[11px] text-muted">{ok ? "Working properly" : "Code 28: Drivers not installed"}</div>
                  </div>
                </div>
                {!ok ? <Button size="sm" onClick={() => installDriver(d.k)}>Install Driver</Button> : <Badge tone="pass">Verified</Badge>}
              </div>
            );
          })}
        </div>
      </Card>

      <Card title="Essential Application Deployment" subtitle="Install Archiver, PDF Reader, Antivirus & Office Suite">
        <div className="space-y-2 text-xs">
          {APPS.map((app) => {
            const on = sw.includes(app.id);
            return (
              <div key={app.id} className="flex items-center justify-between rounded border border-line p-2.5">
                <span className="flex items-center gap-2 font-medium"><Package size={14} className={app.safe ? "text-accent" : "text-fault"} />{app.name}</span>
                <Button size="sm" variant={on ? (app.safe ? "success" : "danger") : "secondary"} onClick={() => toggleSw(app.id)}>
                  {on ? "Installed" : "Install"}
                </Button>
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
