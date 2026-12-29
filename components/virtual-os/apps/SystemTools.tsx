"use client";
import { useState } from "react";
import { AlertTriangle } from "lucide-react";
import type { VosAppProps } from "../types";
import { useLab } from "@/lib/store/lab";
import type { DriverKey } from "@/lib/sim/types";
import { Badge } from "@/components/ui";
import { WinBtn, WinCheck, WinMsg, WinSection, WinTable } from "../ui";

export function FirewallApp({ machine }: VosAppProps) {
  const lab = useLab();
  const fw = lab.machines[machine].firewall;
  const set = (k: keyof typeof fw, v: boolean) => lab.update((d) => { d.machines[machine].firewall[k] = v; });
  const rules: [keyof typeof fw, string, string][] = [
    ["icmpEchoIn", "File and Printer Sharing (Echo Request - ICMPv4-In)", "ICMPv4 · Type 8"],
    ["fileAndPrinterSharing", "File and Printer Sharing (SMB-In)", "TCP 445"],
    ["remoteDesktop", "Remote Desktop - User Mode (TCP-In)", "TCP 3389"],
  ];
  return (
    <div className="scroll-thin h-full space-y-3 overflow-auto bg-canvas p-3">
      <WinSection title="Windows Defender Firewall with Advanced Security — Profiles">
        <WinCheck checked={fw.enabled} onChange={(v) => set("enabled", v)} label="Firewall state: On (Domain, Private and Public profiles)" />
        {!fw.enabled && <WinMsg tone="warn">Firewall is off. This is not recommended — enable the required inbound rules instead.</WinMsg>}
      </WinSection>
      <WinSection title="Inbound Rules">
        <WinTable head={["Name", "Protocol", "Enabled", ""]} rows={rules.map(([k, n, p]) => [n, <span key="p" className="font-mono">{p}</span>, fw[k] ? <Badge key="b" tone="pass">Yes</Badge> : <Badge key="b">No</Badge>, <WinBtn key="t" onClick={() => set(k, !fw[k])}>{fw[k] ? "Disable Rule" : "Enable Rule"}</WinBtn>])} />
      </WinSection>
    </div>
  );
}

const DEV: Record<DriverKey, { cat: string; name: string }> = {
  chipset: { cat: "System devices", name: "Intel(R) 600 Series Chipset Family SATA AHCI Controller" },
  display: { cat: "Display adapters", name: "NVIDIA GeForce GTX 1650" },
  network: { cat: "Network adapters", name: "Intel(R) 82574L Gigabit Network Connection" },
  audio: { cat: "Sound, video and game controllers", name: "Realtek High Definition Audio" },
};

export function DeviceManagerApp({ machine }: VosAppProps) {
  const lab = useLab();
  const drv = lab.machines[machine].drivers;
  const [sel, setSel] = useState<DriverKey | null>(null);
  const [busy, setBusy] = useState(false);
  const update = (k: DriverKey) => {
    setBusy(true);
    setTimeout(() => { lab.update((d) => { d.machines[machine].drivers[k] = "ok"; }); if (k === "network" && lab.machines[machine].nic.dhcp) lab.renewLease(machine); setBusy(false); }, 900);
  };
  return (
    <div className="scroll-thin h-full space-y-3 overflow-auto bg-canvas p-3 text-xs">
      <WinSection title={`Device Manager — ${lab.machines[machine].hostname}`}>
        <ul className="space-y-1">
          {["Computer", "Disk drives", "Keyboards", "Monitors", "Processors"].map((c) => <li key={c} className="text-muted">▸ {c}</li>)}
          {(Object.keys(DEV) as DriverKey[]).map((k) => {
            const bad = drv[k] !== "ok";
            return (
              <li key={k}>
                <div className="text-muted">▾ {bad && k !== "display" ? "Other devices" : DEV[k].cat}</div>
                <button onClick={() => setSel(k)} className={`ml-4 flex items-center gap-1.5 rounded-sm px-1.5 py-0.5 ${sel === k ? "bg-accent text-white" : "hover:bg-slate-100"}`}>
                  {bad && <AlertTriangle size={13} className={sel === k ? "text-white" : "text-warn"} />}
                  {bad ? (k === "display" ? "Microsoft Basic Display Adapter" : k === "network" ? "Ethernet Controller" : k === "audio" ? "Multimedia Audio Controller" : "PCI Device") : DEV[k].name}
                </button>
              </li>
            );
          })}
        </ul>
      </WinSection>
      {sel && (
        <WinSection title="Device status">
          {drv[sel] === "ok" ? <WinMsg tone="pass">This device is working properly.</WinMsg> : <WinMsg tone="warn">{drv[sel] === "missing" ? "The drivers for this device are not installed. (Code 28)" : "This device cannot start. (Code 10) — driver is corrupted."}</WinMsg>}
          {drv[sel] !== "ok" && (
            <div className="mt-2 flex flex-wrap gap-2">
              <WinBtn primary disabled={busy} onClick={() => update(sel)}>{busy ? "Installing…" : "Update driver → Search automatically"}</WinBtn>
              <WinBtn disabled={busy} onClick={() => update(sel)}>Browse: DriverPack / motherboard disc</WinBtn>
            </div>
          )}
        </WinSection>
      )}
    </div>
  );
}

export function ServicesApp({ machine }: VosAppProps) {
  const lab = useLab();
  const svc = lab.machines[machine].services;
  const visible = Object.entries(svc).filter(([n]) => !(n === "DHCP Server" && !lab.server.roles.DHCP) && !(n === "DNS Server" && !lab.server.roles.DNS) && !(n === "Active Directory Domain Services" && !lab.server.isDomainController) && !(n === "Netlogon" && !lab.server.isDomainController));
  return (
    <div className="h-full overflow-auto bg-canvas p-3">
      <WinTable head={["Name", "Status", "Action"]} rows={visible.map(([n, v]) => [n, <span key="s" className={v === "Running" ? "text-pass" : "text-muted"}>{v}</span>, <WinBtn key="b" onClick={() => lab.update((d) => { d.machines[machine].services[n] = v === "Running" ? "Stopped" : "Running"; })}>{v === "Running" ? "Stop" : "Start"}</WinBtn>])} />
    </div>
  );
}
