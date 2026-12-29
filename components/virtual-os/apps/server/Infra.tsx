"use client";
import { useState } from "react";
import { CheckCircle2, ArrowDownCircle, Folder, Printer } from "lucide-react";
import type { VosAppProps } from "../../types";
import { useLab } from "@/lib/store/lab";
import { effectiveIp, ipInRange, ipToInt, isValidIp, isValidMask, sameSubnet } from "@/lib/sim/net";
import type { DhcpScope, NtfsRight, ShareLevel } from "@/lib/sim/types";
import { Badge } from "@/components/ui";
import { WinBtn, WinCheck, WinInput, WinMsg, WinRow, WinSection, WinTable } from "../../ui";

// ─── DHCP Console ───────────────────────────────────────────────────────────
export function DhcpConsoleApp(_: VosAppProps) {
  const lab = useLab();
  const s = lab.server;
  const [f, setF] = useState({
    name: "CSS-LAN",
    start: "192.168.10.100",
    end: "192.168.10.200",
    mask: "255.255.255.0",
    exStart: "192.168.10.100",
    exEnd: "192.168.10.110",
    router: "192.168.10.254",
    dns: effectiveIp(lab, "server").ip || "192.168.10.1",
    domain: s.domainName ?? "css.local",
    active: true,
    leaseDays: "8",
  });
  const [err, setErr] = useState("");
  if (!s.roles.DHCP) return <div className="p-4"><WinMsg tone="warn">DHCP Server role is not installed. Add it in Server Manager.</WinMsg></div>;

  const svcUp = lab.machines.server.services["DHCP Server"] === "Running";
  const authOk = !s.isDomainController || s.dhcp.authorized;
  const clientLease = lab.machines.client.nic.lease;

  const createScope = () => {
    if (!f.name.trim()) return setErr("Scope name is required.");
    if (!isValidIp(f.start) || !isValidIp(f.end) || !isValidMask(f.mask)) return setErr("Enter valid Start IP, End IP, and Subnet Mask.");
    if (!sameSubnet(f.start, f.end, f.mask) || ipToInt(f.start) > ipToInt(f.end)) return setErr("Start IP and End IP must be on the same subnet with Start <= End.");
    if (f.router && !isValidIp(f.router)) return setErr("Invalid router (default gateway) IP.");
    if (f.dns && !isValidIp(f.dns)) return setErr("Invalid DNS server IP.");
    const exclusions: DhcpScope["exclusions"] = [];
    if (f.exStart.trim() && f.exEnd.trim()) {
      if (!isValidIp(f.exStart) || !isValidIp(f.exEnd) || !ipInRange(f.exStart, f.start, f.end) || !ipInRange(f.exEnd, f.start, f.end)) {
        return setErr("Exclusion range must fall within the scope start/end IP range.");
      }
      exclusions.push({ start: f.exStart.trim(), end: f.exEnd.trim() });
    }
    setErr("");
    const scope: DhcpScope = {
      name: f.name.trim(),
      start: f.start.trim(),
      end: f.end.trim(),
      mask: f.mask.trim(),
      router: f.router.trim(),
      dns: f.dns.trim(),
      domainName: f.domain.trim(),
      exclusions,
      active: f.active,
      leaseDays: Math.max(1, Number(f.leaseDays) || 8),
    };
    lab.update((d) => {
      d.server.dhcp.scopes = d.server.dhcp.scopes.filter((x) => x.name !== scope.name).concat(scope);
    });
  };

  return (
    <div className="scroll-thin h-full space-y-3 overflow-auto bg-canvas p-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-line bg-white p-2.5">
        <div className="flex items-center gap-2">
          {svcUp && authOk ? <CheckCircle2 size={16} className="text-pass" /> : <ArrowDownCircle size={16} className="text-fault" />}
          <span className="font-semibold">{lab.machines.server.hostname}{s.domainName ? `.${s.domainName}` : ""}</span>
          <Badge tone={svcUp ? "pass" : "fault"}>Service: {lab.machines.server.services["DHCP Server"]}</Badge>
          {s.isDomainController && <Badge tone={s.dhcp.authorized ? "pass" : "warn"}>{s.dhcp.authorized ? "Authorized in AD" : "Not Authorized"}</Badge>}
        </div>
        <div className="flex gap-1.5">
          <WinBtn onClick={() => lab.update((d) => { d.machines.server.services["DHCP Server"] = svcUp ? "Stopped" : "Running"; })}>
            {svcUp ? "Stop Service" : "Start Service"}
          </WinBtn>
          {s.isDomainController && (
            <WinBtn primary={!s.dhcp.authorized} onClick={() => lab.update((d) => { d.server.dhcp.authorized = !d.server.dhcp.authorized; })}>
              {s.dhcp.authorized ? "Unauthorize" : "Authorize"}
            </WinBtn>
          )}
        </div>
      </div>

      <WinSection title="IPv4 Scopes">
        <WinTable
          head={["Scope", "Pool Range", "Exclusions", "Router / DNS", "State", ""]}
          rows={s.dhcp.scopes.map((sc) => [
            <span key="n" className="font-semibold">{sc.name}</span>,
            <span key="p" className="font-mono">{sc.start} – {sc.end}</span>,
            <span key="e" className="font-mono">{sc.exclusions.map((x) => `${x.start}–${x.end}`).join(", ") || "None"}</span>,
            <span key="r" className="font-mono">{sc.router || "—"} / {sc.dns || "—"}</span>,
            sc.active ? <Badge key="s" tone="pass">Active</Badge> : <Badge key="s" tone="warn">Inactive</Badge>,
            <span key="a" className="flex gap-1">
              <WinBtn onClick={() => lab.update((d) => { const x = d.server.dhcp.scopes.find((y) => y.name === sc.name); if (x) x.active = !x.active; })}>{sc.active ? "Deactivate" : "Activate"}</WinBtn>
              <WinBtn danger onClick={() => lab.update((d) => { d.server.dhcp.scopes = d.server.dhcp.scopes.filter((y) => y.name !== sc.name); })}>Delete</WinBtn>
            </span>,
          ])}
        />
      </WinSection>

      <WinSection title="Address Leases">
        <WinTable
          head={["Client IP Address", "Name", "Unique ID (MAC)", "Lease Expiration"]}
          rows={clientLease ? [[
            <span key="ip" className="font-mono">{clientLease.ip}</span>,
            `${lab.machines.client.hostname}${lab.machines.client.domain ? "." + lab.machines.client.domain : ""}`,
            <span key="m" className="font-mono">{lab.machines.client.nic.mac}</span>,
            new Date(clientLease.obtainedAt + 8 * 86400000).toLocaleDateString(),
          ]] : []}
        />
      </WinSection>

      <WinSection title="New Scope Wizard (IPv4)">
        <div className="grid gap-x-3 sm:grid-cols-2">
          <WinRow label="Scope Name"><WinInput mono={false} value={f.name} onChange={(v) => setF({ ...f, name: v })} /></WinRow>
          <WinRow label="Subnet Mask"><WinInput value={f.mask} onChange={(v) => setF({ ...f, mask: v })} /></WinRow>
          <WinRow label="Start IP address"><WinInput value={f.start} onChange={(v) => setF({ ...f, start: v })} /></WinRow>
          <WinRow label="End IP address"><WinInput value={f.end} onChange={(v) => setF({ ...f, end: v })} /></WinRow>
          <WinRow label="Exclusion Start"><WinInput value={f.exStart} onChange={(v) => setF({ ...f, exStart: v })} placeholder="optional" /></WinRow>
          <WinRow label="Exclusion End"><WinInput value={f.exEnd} onChange={(v) => setF({ ...f, exEnd: v })} placeholder="optional" /></WinRow>
          <WinRow label="Router (Gateway)"><WinInput value={f.router} onChange={(v) => setF({ ...f, router: v })} /></WinRow>
          <WinRow label="DNS Server IP"><WinInput value={f.dns} onChange={(v) => setF({ ...f, dns: v })} /></WinRow>
          <WinRow label="Parent Domain"><WinInput value={f.domain} onChange={(v) => setF({ ...f, domain: v })} /></WinRow>
          <WinRow label="Lease Duration (days)"><WinInput value={f.leaseDays} onChange={(v) => setF({ ...f, leaseDays: v })} /></WinRow>
        </div>
        <WinCheck checked={f.active} onChange={(v) => setF({ ...f, active: v })} label="Yes, I want to activate this scope now" />
        {err && <div className="mt-2"><WinMsg tone="fault">{err}</WinMsg></div>}
        <div className="mt-2 flex justify-end"><WinBtn primary onClick={createScope}>Create / Update Scope</WinBtn></div>
      </WinSection>
    </div>
  );
}

// ─── File and Storage Services (SMB Shares + Share & NTFS Permissions) ─────
const SHARE_LEVELS: ShareLevel[] = ["Read", "Change", "Full Control"];
const NTFS_RIGHTS: NtfsRight[] = ["Read", "Read & Execute", "Write", "Modify", "Full Control"];

export function FileStorageApp(_: VosAppProps) {
  const lab = useLab();
  const srv = lab.machines.server;
  const nb = lab.server.netbiosName ?? "CSS";
  const [name, setName] = useState("RedirectedFolders");
  const [path, setPath] = useState("C:\\Shares\\RedirectedFolders");
  const [sel, setSel] = useState<string | null>(srv.shares[0]?.name ?? null);
  const [spPrincipal, setSpPrincipal] = useState(`${nb}\\Domain Users`);
  const [spLevel, setSpLevel] = useState<ShareLevel>("Full Control");
  const [ntPrincipal, setNtPrincipal] = useState(`${nb}\\CSS-Trainees`);
  const [ntRight, setNtRight] = useState<NtfsRight>("Modify");

  const principals = [
    "Everyone",
    "Authenticated Users",
    "Administrators",
    `${nb}\\Domain Users`,
    ...lab.server.ous.map((o) => `${nb}\\${o}`),
    ...lab.server.groups.map((g) => `${nb}\\${g.name}`),
    ...lab.server.users.map((u) => `${nb}\\${u.username}`),
  ].filter((v, i, a) => a.indexOf(v) === i);

  const createShare = () => {
    const n = name.trim();
    if (!n || !path.trim()) return;
    lab.update((d) => {
      d.machines.server.firewall.fileAndPrinterSharing = true;
      d.machines.server.fileAndPrinterSharing = true;
      d.machines.server.shares = d.machines.server.shares.filter((x) => x.name.toLowerCase() !== n.toLowerCase()).concat({
        name: n,
        path: path.trim(),
        sharePerms: [{ principal: "Administrators", level: "Full Control" }, { principal: `${nb}\\Domain Users`, level: "Change" }],
        ntfsPerms: [{ principal: "Administrators", rights: "Full Control" }, { principal: `${nb}\\Domain Users`, rights: "Modify" }],
      });
    });
    setSel(n);
  };

  const active = srv.shares.find((s) => s.name === sel) ?? srv.shares[0];

  return (
    <div className="scroll-thin h-full space-y-3 overflow-auto bg-canvas p-3 text-xs">
      <WinSection title="New Share Wizard — SMB Share - Quick">
        <div className="grid gap-x-3 sm:grid-cols-2">
          <WinRow label="Share name"><WinInput mono={false} value={name} onChange={(v) => { setName(v); setPath(`C:\\Shares\\${v}`); }} /></WinRow>
          <WinRow label="Local path"><WinInput value={path} onChange={setPath} /></WinRow>
        </div>
        <div className="mt-1 flex items-center justify-between">
          <span className="font-mono text-[11px] text-muted">Remote path: \\{srv.hostname}\{name || "Share"}</span>
          <WinBtn primary onClick={createShare}>Create Share</WinBtn>
        </div>
      </WinSection>

      <WinSection title="Shares">
        <WinTable
          head={["Name", "Local Path", "UNC Path", ""]}
          rows={srv.shares.map((sh) => [
            <span key="n" className="flex items-center gap-1 font-semibold"><Folder size={12} className="text-accent" />{sh.name}</span>,
            <span key="p" className="font-mono">{sh.path}</span>,
            <span key="u" className="font-mono">\\{srv.hostname}\{sh.name}</span>,
            <span key="a" className="flex gap-1">
              <WinBtn onClick={() => setSel(sh.name)}>Properties</WinBtn>
              <WinBtn danger onClick={() => lab.update((d) => { d.machines.server.shares = d.machines.server.shares.filter((x) => x.name !== sh.name); })}>Stop Sharing</WinBtn>
            </span>,
          ])}
        />
      </WinSection>

      {active && (
        <div className="grid gap-3 md:grid-cols-2">
          <WinSection title={`${active.name} Properties ▸ Sharing ▸ Permissions`}>
            <WinTable
              head={["Group or user", "Share Permission", ""]}
              rows={active.sharePerms.map((p) => [
                <span key="pr" className="font-mono">{p.principal}</span>,
                p.level,
                <WinBtn key="rm" danger onClick={() => lab.update((d) => { const s = d.machines.server.shares.find((x) => x.name === active.name); if (s) s.sharePerms = s.sharePerms.filter((y) => y.principal !== p.principal); })}>Remove</WinBtn>,
              ])}
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              <select className="h-7 flex-1 rounded-sm border border-slate-300 px-1" value={spPrincipal} onChange={(e) => setSpPrincipal(e.target.value)}>
                {principals.map((p) => <option key={p}>{p}</option>)}
              </select>
              <select className="h-7 rounded-sm border border-slate-300 px-1" value={spLevel} onChange={(e) => setSpLevel(e.target.value as ShareLevel)}>
                {SHARE_LEVELS.map((l) => <option key={l}>{l}</option>)}
              </select>
              <WinBtn primary onClick={() => lab.update((d) => {
                const s = d.machines.server.shares.find((x) => x.name === active.name);
                if (!s) return;
                s.sharePerms = s.sharePerms.filter((y) => y.principal.toLowerCase() !== spPrincipal.toLowerCase()).concat({ principal: spPrincipal, level: spLevel });
              })}>Add / Set</WinBtn>
            </div>
          </WinSection>

          <WinSection title={`${active.name} Properties ▸ Security (NTFS)`}>
            <WinTable
              head={["Group or user", "NTFS Rights", ""]}
              rows={active.ntfsPerms.map((p) => [
                <span key="pr" className="font-mono">{p.principal}</span>,
                p.rights,
                <WinBtn key="rm" danger onClick={() => lab.update((d) => { const s = d.machines.server.shares.find((x) => x.name === active.name); if (s) s.ntfsPerms = s.ntfsPerms.filter((y) => y.principal !== p.principal); })}>Remove</WinBtn>,
              ])}
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              <select className="h-7 flex-1 rounded-sm border border-slate-300 px-1" value={ntPrincipal} onChange={(e) => setNtPrincipal(e.target.value)}>
                {principals.map((p) => <option key={p}>{p}</option>)}
              </select>
              <select className="h-7 rounded-sm border border-slate-300 px-1" value={ntRight} onChange={(e) => setNtRight(e.target.value as NtfsRight)}>
                {NTFS_RIGHTS.map((r) => <option key={r}>{r}</option>)}
              </select>
              <WinBtn primary onClick={() => lab.update((d) => {
                const s = d.machines.server.shares.find((x) => x.name === active.name);
                if (!s) return;
                s.ntfsPerms = s.ntfsPerms.filter((y) => y.principal.toLowerCase() !== ntPrincipal.toLowerCase()).concat({ principal: ntPrincipal, rights: ntRight });
              })}>Add / Set</WinBtn>
            </div>
          </WinSection>
        </div>
      )}
    </div>
  );
}

// ─── Print Management ───────────────────────────────────────────────────────
export function PrintManagementApp(_: VosAppProps) {
  const lab = useLab();
  const [name, setName] = useState("CSS-LaserJet");
  const [driver, setDriver] = useState("HP Universal Printing PCL 6");
  const [shared, setShared] = useState(true);
  if (!lab.server.roles.PRINT) return <div className="p-4"><WinMsg tone="warn">Print and Document Services role is not installed.</WinMsg></div>;

  return (
    <div className="scroll-thin h-full space-y-3 overflow-auto bg-canvas p-3 text-xs">
      <WinSection title="Add Network / Local Printer">
        <div className="grid gap-x-3 sm:grid-cols-2">
          <WinRow label="Printer name"><WinInput mono={false} value={name} onChange={setName} /></WinRow>
          <WinRow label="Driver"><WinInput mono={false} value={driver} onChange={setDriver} /></WinRow>
        </div>
        <WinCheck checked={shared} onChange={setShared} label={`Share this printer as "${name}"`} />
        <div className="mt-1 flex justify-end">
          <WinBtn primary onClick={() => {
            if (!name.trim()) return;
            lab.update((d) => {
              d.machines.server.firewall.fileAndPrinterSharing = true;
              d.server.printers = d.server.printers.filter((p) => p.name !== name.trim()).concat({ name: name.trim(), driver, shared, shareName: name.trim() });
            });
          }}>Install Printer</WinBtn>
        </div>
      </WinSection>
      <WinSection title={`Print Servers ▸ ${lab.machines.server.hostname} ▸ Printers`}>
        <WinTable
          head={["Printer Name", "Driver", "Shared", "Share Path", ""]}
          rows={lab.server.printers.map((p) => [
            <span key="n" className="flex items-center gap-1 font-semibold"><Printer size={12} />{p.name}</span>,
            p.driver,
            p.shared ? <Badge key="s" tone="pass">Yes</Badge> : <Badge key="s">No</Badge>,
            <span key="u" className="font-mono">{p.shared ? `\\\\${lab.machines.server.hostname}\\${p.shareName}` : "—"}</span>,
            <WinBtn key="d" danger onClick={() => lab.update((d) => { d.server.printers = d.server.printers.filter((x) => x.name !== p.name); })}>Delete</WinBtn>,
          ])}
        />
      </WinSection>
    </div>
  );
}
