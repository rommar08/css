"use client";
import { useState } from "react";
import type { VosAppProps } from "../types";
import { useLab } from "@/lib/store/lab";
import { effectiveIp, isValidIp, isValidMask, sameSubnet } from "@/lib/sim/net";
import type { NetworkProfile } from "@/lib/sim/types";
import { Mono } from "@/components/ui";
import { WinBtn, WinCheck, WinInput, WinMsg, WinRadio, WinRow, WinSection } from "../ui";

/** Network & Sharing Center + Ethernet0 IPv4 properties + advanced sharing. */
export function NetworkSettingsApp({ machine }: VosAppProps) {
  const lab = useLab();
  const m = lab.machines[machine];
  const eff = effectiveIp(lab, machine);
  const n = m.nic;
  const [f, setF] = useState({ dhcp: n.dhcp, ip: n.ip, mask: n.mask, gateway: n.gateway, dnsAuto: n.dnsAuto && n.dhcp, dns1: n.dns1, dns2: n.dns2 });
  const [msg, setMsg] = useState<{ tone: "pass" | "fault" | "warn"; text: string } | null>(null);
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));

  const apply = () => {
    if (!f.dhcp) {
      if (!isValidIp(f.ip)) return setMsg({ tone: "fault", text: "The IP address you entered is not valid." });
      if (!isValidMask(f.mask)) return setMsg({ tone: "fault", text: "The subnet mask entered is not valid. Please enter a valid mask." });
      if (f.gateway && !isValidIp(f.gateway)) return setMsg({ tone: "fault", text: "The default gateway is not valid." });
    }
    if (!f.dnsAuto && ((f.dns1 && !isValidIp(f.dns1)) || (f.dns2 && !isValidIp(f.dns2)))) return setMsg({ tone: "fault", text: "The DNS server address is not valid." });
    lab.update((d) => {
      const x = d.machines[machine].nic;
      x.dhcp = f.dhcp; x.ip = f.ip.trim(); x.mask = f.mask.trim(); x.gateway = f.gateway.trim();
      x.dnsAuto = f.dhcp ? f.dnsAuto : false; x.dns1 = f.dns1.trim(); x.dns2 = f.dns2.trim();
      if (!f.dhcp) x.lease = null;
    });
    if (f.dhcp) lab.renewLease(machine);
    const warn = !f.dhcp && f.gateway && !sameSubnet(f.ip, f.gateway, f.mask) ? "Warning: the default gateway is not on the same network segment (subnet) defined by the IP address and subnet mask." : null;
    setMsg(warn ? { tone: "warn", text: warn } : { tone: "pass", text: "Settings applied to Ethernet0." });
  };

  return (
    <div className="scroll-thin h-full space-y-3 overflow-auto bg-canvas p-3">
      <WinSection title="Network and Sharing Center — View your active networks">
        <div className="grid gap-2 text-xs sm:grid-cols-2">
          <div><div className="font-semibold">{m.domain ?? (eff.source === "apipa" ? "Unidentified network" : "Network")}</div><div className="text-muted">{m.networkProfile} network · Access type: {eff.state !== "connected" ? "Not connected" : eff.source === "apipa" ? "No network access" : "No Internet"}</div></div>
          <div className="space-y-0.5">
            <div>Connections: Ethernet0 — <span className={eff.state !== "connected" ? "text-fault" : eff.source === "apipa" ? "text-warn" : "text-pass"}>{eff.state === "connected" ? "Connected" : eff.state === "no-driver" ? "Driver unavailable" : "Network cable unplugged"}</span></div>
            <div>IPv4: <Mono>{eff.ip || "—"}</Mono> / <Mono>{eff.mask || "—"}</Mono> ({eff.source})</div>
            <div>Gateway: <Mono>{eff.gateway || "—"}</Mono> · DNS: <Mono>{eff.dns.join(", ") || "—"}</Mono></div>
          </div>
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          <WinBtn onClick={() => lab.update((d) => { d.machines[machine].nic.enabled = !d.machines[machine].nic.enabled; })}>{n.enabled ? "Disable" : "Enable"} adapter</WinBtn>
          <WinBtn onClick={() => lab.update((d) => { d.machines[machine].nic.cableConnected = !d.machines[machine].nic.cableConnected; })}>{n.cableConnected ? "Unplug" : "Plug in"} cable</WinBtn>
          <span className="self-center font-mono text-[11px] text-muted">MAC {n.mac}</span>
        </div>
      </WinSection>

      <WinSection title="Ethernet0 Properties → Internet Protocol Version 4 (TCP/IPv4) Properties">
        <WinRadio name={`ip-${machine}`} checked={f.dhcp} onChange={() => set({ dhcp: true })} label="Obtain an IP address automatically" />
        <WinRadio name={`ip-${machine}`} checked={!f.dhcp} onChange={() => set({ dhcp: false, dnsAuto: false })} label="Use the following IP address:" />
        <div className="ml-5">
          <WinRow label="IP address:"><WinInput value={f.ip} disabled={f.dhcp} onChange={(v) => set({ ip: v })} placeholder="192.168.10.1" /></WinRow>
          <WinRow label="Subnet mask:"><WinInput value={f.mask} disabled={f.dhcp} onChange={(v) => set({ mask: v })} placeholder="255.255.255.0" /></WinRow>
          <WinRow label="Default gateway:"><WinInput value={f.gateway} disabled={f.dhcp} onChange={(v) => set({ gateway: v })} /></WinRow>
        </div>
        <div className="mt-2" />
        <WinRadio name={`dns-${machine}`} checked={f.dnsAuto} onChange={() => f.dhcp && set({ dnsAuto: true })} label="Obtain DNS server address automatically" />
        <WinRadio name={`dns-${machine}`} checked={!f.dnsAuto} onChange={() => set({ dnsAuto: false })} label="Use the following DNS server addresses:" />
        <div className="ml-5">
          <WinRow label="Preferred DNS server:"><WinInput value={f.dns1} disabled={f.dnsAuto} onChange={(v) => set({ dns1: v })} /></WinRow>
          <WinRow label="Alternate DNS server:"><WinInput value={f.dns2} disabled={f.dnsAuto} onChange={(v) => set({ dns2: v })} /></WinRow>
        </div>
        {msg && <div className="mt-2"><WinMsg tone={msg.tone}>{msg.text}</WinMsg></div>}
        <div className="mt-2 flex justify-end gap-2"><WinBtn primary onClick={apply}>OK</WinBtn></div>
      </WinSection>

      <WinSection title="Advanced sharing settings">
        <WinRow label="Network profile">
          <select className="h-7 rounded-sm border border-slate-300 px-1 text-xs" value={m.networkProfile} onChange={(e) => lab.update((d) => { d.machines[machine].networkProfile = e.target.value as NetworkProfile; })}>
            {(["Public", "Private", ...(m.domain ? ["Domain"] : [])] as NetworkProfile[]).map((p) => <option key={p}>{p}</option>)}
          </select>
        </WinRow>
        <WinCheck checked={m.networkDiscovery} onChange={(v) => lab.update((d) => { d.machines[machine].networkDiscovery = v; })} label="Turn on network discovery" />
        <WinCheck checked={m.fileAndPrinterSharing} onChange={(v) => lab.update((d) => { d.machines[machine].fileAndPrinterSharing = v; d.machines[machine].firewall.fileAndPrinterSharing = v; d.machines[machine].firewall.icmpEchoIn = v || d.machines[machine].firewall.icmpEchoIn; })} label="Turn on file and printer sharing (also enables the matching firewall rules)" />
      </WinSection>
    </div>
  );
}
