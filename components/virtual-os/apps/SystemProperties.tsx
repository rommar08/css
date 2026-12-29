"use client";
import { useState } from "react";
import type { VosAppProps } from "../types";
import { useLab } from "@/lib/store/lab";
import { domainJoinError } from "@/lib/sim/net";
import { WinBtn, WinCheck, WinInput, WinMsg, WinRadio, WinRow, WinSection } from "../ui";

/** System Properties: Computer Name / Domain changes / Remote Desktop. */
export function SystemPropertiesApp({ machine }: VosAppProps) {
  const lab = useLab();
  const m = lab.machines[machine];
  const [name, setName] = useState(m.pendingHostname ?? m.hostname);
  const [mode, setMode] = useState<"domain" | "workgroup">(m.domain || m.pendingDomain ? "domain" : "workgroup");
  const [domain, setDomain] = useState(m.pendingDomain ?? m.domain ?? "");
  const [cred, setCred] = useState<{ open: boolean; user: string; pw: string }>({ open: false, user: "", pw: "" });
  const [msg, setMsg] = useState<{ tone: "pass" | "fault" | "warn" | "info"; text: string } | null>(null);
  const isDc = machine === "server" && lab.server.isDomainController;

  const applyName = () => {
    const v = name.trim().toUpperCase();
    if (!/^[A-Z0-9-]{1,15}$/.test(v) || /^\d+$/.test(v)) return setMsg({ tone: "fault", text: "The new computer name is invalid. Use up to 15 letters, numbers and hyphens." });
    if (v === m.hostname) return setMsg({ tone: "info", text: "Name unchanged." });
    lab.update((d) => { d.machines[machine].pendingHostname = v; d.machines[machine].pendingReboot = true; });
    setMsg({ tone: "warn", text: "You must restart your computer to apply these changes." });
  };

  const join = () => {
    const err = domainJoinError(lab, machine, domain);
    if (err) return setMsg({ tone: "fault", text: err });
    setCred({ open: true, user: "", pw: "" });
  };
  const confirmCred = () => {
    const u = cred.user.replace(/^.*\\/, "").toLowerCase();
    const ok = (u === "administrator" && cred.pw.length > 0) || lab.server.users.some((x) => x.username.toLowerCase() === u && x.password === cred.pw && x.enabled);
    if (!ok) return setMsg({ tone: "fault", text: "The following error occurred attempting to join the domain:\n\nThe user name or password is incorrect." });
    setCred({ open: false, user: "", pw: "" });
    lab.update((d) => { d.machines[machine].pendingDomain = domain.trim().toLowerCase(); d.machines[machine].pendingReboot = true; });
    setMsg({ tone: "pass", text: `Welcome to the ${domain.trim().toLowerCase()} domain.\n\nYou must restart your computer to apply these changes.` });
  };
  const leave = () => {
    lab.update((d) => { d.machines[machine].pendingDomain = ""; d.machines[machine].pendingReboot = true; });
    setMsg({ tone: "warn", text: "Welcome to the WORKGROUP workgroup. Restart to apply." });
  };

  return (
    <div className="scroll-thin h-full space-y-3 overflow-auto bg-canvas p-3">
      <WinSection title="Computer Name/Domain Changes">
        <WinRow label="Full computer name:"><span className="font-mono text-xs">{m.hostname}{m.domain ? "." + m.domain : ""}</span></WinRow>
        <WinRow label="Computer name:"><WinInput value={name} onChange={setName} disabled={isDc} /></WinRow>
        <div className="mt-1 flex justify-end"><WinBtn onClick={applyName} disabled={isDc}>Change name</WinBtn></div>
        {isDc ? (
          <WinMsg>This computer is a domain controller for {lab.server.domainName}. Domain membership is managed by AD DS.</WinMsg>
        ) : (
          <div className="mt-2 border-t border-line pt-2">
            <div className="text-xs font-semibold">Member of</div>
            <WinRadio name={`mem-${machine}`} checked={mode === "domain"} onChange={() => setMode("domain")} label="Domain:" />
            {mode === "domain" && <div className="ml-5"><WinInput value={domain} onChange={setDomain} placeholder="css.local" /></div>}
            <WinRadio name={`mem-${machine}`} checked={mode === "workgroup"} onChange={() => setMode("workgroup")} label="Workgroup: WORKGROUP" />
            <div className="mt-2 flex justify-end gap-2">{mode === "domain" ? <WinBtn primary onClick={join} disabled={!domain.trim()}>OK — Join domain</WinBtn> : m.domain ? <WinBtn onClick={leave}>Leave domain</WinBtn> : null}</div>
          </div>
        )}
        {cred.open && (
          <div className="mt-2 rounded border border-line bg-canvas p-2">
            <div className="mb-1 text-xs font-semibold">Windows Security — Enter the name and password of an account with permission to join the domain.</div>
            <WinRow label="User name"><WinInput value={cred.user} onChange={(v) => setCred({ ...cred, user: v })} placeholder="Administrator" /></WinRow>
            <WinRow label="Password"><WinInput type="password" value={cred.pw} onChange={(v) => setCred({ ...cred, pw: v })} /></WinRow>
            <div className="flex justify-end gap-2"><WinBtn onClick={() => setCred({ open: false, user: "", pw: "" })}>Cancel</WinBtn><WinBtn primary onClick={confirmCred}>OK</WinBtn></div>
          </div>
        )}
        {msg && <div className="mt-2"><WinMsg tone={msg.tone}>{msg.text}</WinMsg></div>}
        {m.pendingReboot && <div className="mt-2 flex justify-end"><WinBtn primary onClick={() => lab.reboot(machine)}>Restart Now</WinBtn></div>}
      </WinSection>
      <WinSection title="Remote">
        <WinCheck checked={m.rdpEnabled} onChange={(v) => lab.update((d) => { d.machines[machine].rdpEnabled = v; d.machines[machine].firewall.remoteDesktop = v; d.machines[machine].services.TermService = v ? "Running" : "Stopped"; })} label="Allow remote connections to this computer (Remote Desktop)" />
        <WinCheck checked label="Allow connections only from computers running Remote Desktop with Network Level Authentication (recommended)" onChange={() => {}} />
      </WinSection>
    </div>
  );
}
