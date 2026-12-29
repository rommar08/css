"use client";
import { useState } from "react";
import { Flag } from "lucide-react";
import type { VosAppProps } from "../../types";
import { useLab } from "@/lib/store/lab";
import { effectiveIp } from "@/lib/sim/net";
import type { ServerRole } from "@/lib/sim/types";
import { Badge, Mono } from "@/components/ui";
import { WinBtn, WinCheck, WinInput, WinMsg, WinRow, WinSection } from "../../ui";

const ROLES: { id: ServerRole; name: string; desc: string }[] = [
  { id: "ADDS", name: "Active Directory Domain Services", desc: "Stores information about objects on the network (users, computers)." },
  { id: "DHCP", name: "DHCP Server", desc: "Centrally configure, manage and provide temporary IP addresses." },
  { id: "DNS", name: "DNS Server", desc: "Provides name resolution for TCP/IP networks." },
  { id: "FILE", name: "File and Storage Services", desc: "File Server, shares and storage management." },
  { id: "PRINT", name: "Print and Document Services", desc: "Centralize print server and network printer tasks." },
];

const PAGES = ["Before You Begin", "Installation Type", "Server Selection", "Server Roles", "Features", "Confirmation", "Results"];

export function ServerManagerApp({ openApp }: VosAppProps) {
  const lab = useLab();
  const srv = lab.machines.server;
  const eff = effectiveIp(lab, "server");
  const [view, setView] = useState<"dash" | "wizard" | "promote">("dash");
  const needsPromote = lab.server.roles.ADDS && !lab.server.isDomainController;
  const dhcpPending = lab.server.roles.DHCP && lab.server.isDomainController && !lab.server.dhcp.authorized;

  if (view === "wizard") return <AddRolesWizard onDone={() => setView("dash")} />;
  if (view === "promote") return <PromoteWizard onDone={() => setView("dash")} />;

  return (
    <div className="scroll-thin h-full space-y-3 overflow-auto bg-canvas p-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-sm font-semibold">Server Manager ▸ Dashboard</div>
        <div className="flex gap-2">
          {(needsPromote || dhcpPending) && <Badge tone="warn"><Flag size={11} /> Post-deployment configuration</Badge>}
          <WinBtn primary onClick={() => setView("wizard")}>Manage ▸ Add Roles and Features</WinBtn>
        </div>
      </div>
      {needsPromote && <WinMsg tone="warn">Configuration required for Active Directory Domain Services at {srv.hostname}. <button className="font-semibold underline" onClick={() => setView("promote")}>Promote this server to a domain controller</button></WinMsg>}
      {dhcpPending && <WinMsg tone="warn">Configuration required for DHCP Server. <button className="font-semibold underline" onClick={() => lab.update((d) => { d.server.dhcp.authorized = true; d.server.groups.push({ name: "DHCP Administrators", members: ["Administrator"] }, { name: "DHCP Users", members: [] }); })}>Complete DHCP configuration (authorize in AD)</button></WinMsg>}
      <WinSection title="Local Server — Properties">
        <WinRow label="Computer name"><button className="font-mono text-accent underline" onClick={() => openApp("system-properties")}>{srv.hostname}{srv.pendingHostname ? ` → ${srv.pendingHostname} (restart pending)` : ""}</button></WinRow>
        <WinRow label={lab.server.isDomainController ? "Domain" : "Workgroup"}><span className="font-mono">{srv.domain ?? srv.workgroup}</span></WinRow>
        <WinRow label="Ethernet0"><button className="font-mono text-accent underline" onClick={() => openApp("network-settings")}>{srv.nic.dhcp ? `IPv4 address assigned by DHCP${eff.source === "apipa" ? ` (${eff.ip})` : ""}, IPv6 enabled` : `${eff.ip || srv.nic.ip}, IPv6 enabled`}</button></WinRow>
        <WinRow label="Windows Defender Firewall"><button className="text-accent underline" onClick={() => openApp("firewall")}>{srv.firewall.enabled ? "Domain: On" : "Off"} · ICMP {srv.firewall.icmpEchoIn ? "allowed" : "blocked"}</button></WinRow>
        <WinRow label="Remote Desktop"><button className="text-accent underline" onClick={() => openApp("system-properties")}>{srv.rdpEnabled ? "Enabled" : "Disabled"}</button></WinRow>
      </WinSection>
      <WinSection title="Roles and Server Groups">
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {ROLES.map((r) => (
            <div key={r.id} className={`rounded border p-2 ${lab.server.roles[r.id] ? "border-emerald-200 bg-pass-soft" : "border-line bg-white text-muted"}`}>
              <div className="font-semibold">{r.name}</div>
              <div>{lab.server.roles[r.id] ? "Installed" : "Not installed"}</div>
            </div>
          ))}
        </div>
      </WinSection>
      <WinSection title="Tools">
        <div className="flex flex-wrap gap-2">
          {[["aduc", "Active Directory Users and Computers"], ["dns-manager", "DNS"], ["dhcp-console", "DHCP"], ["gpmc", "Group Policy Management"], ["file-storage", "File and Storage Services"], ["print-management", "Print Management"], ["services", "Services"]].map(([id, n]) => <WinBtn key={id} onClick={() => openApp(id)}>{n}</WinBtn>)}
        </div>
      </WinSection>
    </div>
  );
}

function AddRolesWizard({ onDone }: { onDone: () => void }) {
  const lab = useLab();
  const [page, setPage] = useState(0);
  const [sel, setSel] = useState<Record<ServerRole, boolean>>({ ...lab.server.roles });
  const [progress, setProgress] = useState(0);
  const staticIp = !lab.machines.server.nic.dhcp;
  const newRoles = ROLES.filter((r) => sel[r.id] && !lab.server.roles[r.id]);

  const install = () => {
    setPage(6);
    let p = 0;
    const t = setInterval(() => {
      p += 20;
      setProgress(p);
      if (p >= 100) {
        clearInterval(t);
        lab.update((d) => {
          for (const r of newRoles) d.server.roles[r.id] = true;
          const s = d.machines.server.services;
          if (sel.DNS) s["DNS Server"] = "Running";
          if (sel.DHCP) s["DHCP Server"] = "Running";
          if (sel.PRINT) s.Spooler = "Running";
        });
      }
    }, 350);
  };

  return (
    <div className="flex h-full min-h-0 flex-col bg-white text-xs md:flex-row">
      <ol className="scroll-thin flex shrink-0 gap-1 overflow-x-auto border-b border-line bg-canvas p-2 md:w-44 md:flex-col md:border-b-0 md:border-r">
        {PAGES.map((p, i) => <li key={p} className={`whitespace-nowrap rounded-sm px-2 py-1 ${i === page ? "bg-accent text-white" : i < page ? "text-ink" : "text-muted"}`}>{p}</li>)}
      </ol>
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="scroll-thin min-h-0 flex-1 space-y-2 overflow-auto p-3">
          <div className="text-sm font-semibold">{PAGES[page]}</div>
          {page === 0 && <p>This wizard helps you install roles, role services, or features. Verify the administrator account has a strong password, network settings such as static IP addresses are configured, and the most current security updates are installed.</p>}
          {page === 1 && <WinCheck checked onChange={() => {}} label="Role-based or feature-based installation" />}
          {page === 2 && <div className="rounded border border-accent bg-accent-soft p-2 font-mono">{lab.machines.server.hostname} · {effectiveIp(lab, "server").ip || "—"} · Microsoft Windows Server 2022 Standard</div>}
          {page === 3 && (
            <div className="space-y-1">
              {ROLES.map((r) => (
                <div key={r.id}>
                  <WinCheck checked={sel[r.id]} disabled={lab.server.roles[r.id]} onChange={(v) => setSel({ ...sel, [r.id]: v })} label={<><b>{r.name}</b>{lab.server.roles[r.id] && " (Installed)"} <span className="text-muted">— {r.desc}</span></>} />
                </div>
              ))}
              {(sel.DNS || sel.ADDS || sel.DHCP) && !staticIp && <WinMsg tone="warn">Validation Results: This computer has dynamically assigned IP address(es). For reliable DNS/DHCP/AD DS operation, assign a static IP address to all physical network adapters.</WinMsg>}
            </div>
          )}
          {page === 4 && <p>Features: .NET Framework 4.8, Group Policy Management, RSAT (AD DS and AD LDS Tools, DNS Server Tools, DHCP Server Tools) will be added with the selected roles.</p>}
          {page === 5 && <div><p className="mb-1">Install the following roles, role services, or features on {lab.machines.server.hostname}:</p>{newRoles.length ? <ul className="list-disc pl-5">{newRoles.map((r) => <li key={r.id}>{r.name}</li>)}</ul> : <WinMsg tone="warn">No new roles selected.</WinMsg>}<WinCheck checked onChange={() => {}} label="Restart the destination server automatically if required" /></div>}
          {page === 6 && (
            <div className="space-y-2">
              <div className="h-2 overflow-hidden rounded bg-slate-100"><div className="h-full bg-accent transition-all" style={{ width: `${progress}%` }} /></div>
              <div>{progress < 100 ? "Feature installation — Installation started on " + lab.machines.server.hostname : `Installation succeeded on ${lab.machines.server.hostname}.`}</div>
              {progress >= 100 && sel.ADDS && !lab.server.isDomainController && <WinMsg tone="warn">Additional steps are required to make this machine a domain controller. Promote this server to a domain controller.</WinMsg>}
            </div>
          )}
        </div>
        <div className="flex justify-end gap-2 border-t border-line p-2">
          {page < 6 && <WinBtn disabled={page === 0} onClick={() => setPage(page - 1)}>&lt; Previous</WinBtn>}
          {page < 5 && <WinBtn primary onClick={() => setPage(page + 1)}>Next &gt;</WinBtn>}
          {page === 5 && <WinBtn primary disabled={!newRoles.length} onClick={install}>Install</WinBtn>}
          {page === 6 ? <WinBtn primary disabled={progress < 100} onClick={onDone}>Close</WinBtn> : <WinBtn onClick={onDone}>Cancel</WinBtn>}
        </div>
      </div>
    </div>
  );
}

function PromoteWizard({ onDone }: { onDone: () => void }) {
  const lab = useLab();
  const [domain, setDomain] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const netbios = (domain.split(".")[0] ?? "").toUpperCase().slice(0, 15);

  const promote = () => {
    if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(domain.trim())) return setErr("The root domain name is not valid. Use a fully qualified domain name such as css.local.");
    if (pw.length < 8 || !/[A-Z]/.test(pw) || !/[a-z]/.test(pw) || !/\d/.test(pw)) return setErr("The DSRM password does not meet complexity requirements.");
    if (pw !== pw2) return setErr("The passwords do not match.");
    if (lab.machines.server.nic.dhcp) return setErr("Prerequisites Check failed: Verification of prerequisites for Domain Controller promotion failed. This computer has at least one physical network adapter that does not have static IP address(es) assigned.");
    setErr("");
    setBusy(true);
    setTimeout(() => {
      const d0 = domain.trim().toLowerCase();
      lab.update((d) => {
        const ip = d.machines.server.nic.ip;
        d.server.isDomainController = true;
        d.server.domainName = d0;
        d.server.netbiosName = netbios;
        d.server.dsrmPassword = pw;
        d.server.roles.DNS = true;
        d.machines.server.domain = d0;
        d.machines.server.workgroup = "";
        d.machines.server.networkProfile = "Domain";
        d.machines.server.loggedInUser = `${netbios}\\Administrator`;
        Object.assign(d.machines.server.services, { "Active Directory Domain Services": "Running", Netlogon: "Running", "DNS Server": "Running" });
        if (d.machines.server.nic.dnsAuto || !d.machines.server.nic.dns1) { d.machines.server.nic.dnsAuto = false; d.machines.server.nic.dns1 = "127.0.0.1"; }
        d.server.dnsZones = [{ name: d0, records: [{ name: "@", type: "SOA", value: `${d.machines.server.hostname.toLowerCase()}.${d0}` }, { name: "@", type: "NS", value: `${d.machines.server.hostname.toLowerCase()}.${d0}` }, { name: "@", type: "A", value: ip }, { name: d.machines.server.hostname.toLowerCase(), type: "A", value: ip }, { name: "_ldap._tcp.dc._msdcs", type: "SRV", value: `0 100 389 ${d.machines.server.hostname.toLowerCase()}.${d0}` }] }];
      });
      lab.reboot("server");
      setBusy(false);
      onDone();
    }, 1500);
  };

  return (
    <div className="scroll-thin h-full space-y-3 overflow-auto bg-canvas p-3 text-xs">
      <div className="text-sm font-semibold">Active Directory Domain Services Configuration Wizard</div>
      <WinSection title="Deployment Configuration">
        <WinCheck checked onChange={() => {}} label="Add a new forest" />
        <WinRow label="Root domain name:"><WinInput value={domain} onChange={setDomain} placeholder="css.local" /></WinRow>
      </WinSection>
      <WinSection title="Domain Controller Options">
        <WinRow label="Forest / Domain functional level">Windows Server 2016</WinRow>
        <WinCheck checked onChange={() => {}} label="Domain Name System (DNS) server" />
        <WinCheck checked onChange={() => {}} label="Global Catalog (GC)" />
        <WinRow label="DSRM password:"><WinInput type="password" value={pw} onChange={setPw} /></WinRow>
        <WinRow label="Confirm password:"><WinInput type="password" value={pw2} onChange={setPw2} /></WinRow>
      </WinSection>
      <WinSection title="Additional Options / Paths">
        <WinRow label="NetBIOS domain name:"><Mono>{netbios || "—"}</Mono></WinRow>
        <WinRow label="Database / Log / SYSVOL"><Mono>C:\Windows\NTDS · C:\Windows\SYSVOL</Mono></WinRow>
      </WinSection>
      {err && <WinMsg tone="fault">{err}</WinMsg>}
      {busy && <WinMsg>Installing… The server will restart automatically. You are about to be signed out.</WinMsg>}
      <div className="flex justify-end gap-2"><WinBtn onClick={onDone}>Cancel</WinBtn><WinBtn primary disabled={busy} onClick={promote}>Install</WinBtn></div>
    </div>
  );
}
