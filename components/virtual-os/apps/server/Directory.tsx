"use client";
import { useState } from "react";
import { Folder, User, Users, Monitor, Server, FileCog } from "lucide-react";
import type { VosAppProps } from "../../types";
import { useLab } from "@/lib/store/lab";
import { isValidIp } from "@/lib/sim/net";
import { Badge } from "@/components/ui";
import { Mmc, TreeItem, WinBtn, WinCheck, WinInput, WinMsg, WinRow, WinSection, WinTable } from "../../ui";

function NeedDc({ what }: { what: string }) {
  return <div className="p-4"><WinMsg tone="warn">{what} is unavailable: this server is not a domain controller. Install AD DS and promote the server first.</WinMsg></div>;
}

// ─── Active Directory Users and Computers ───────────────────────────────────
export function AducApp(_: VosAppProps) {
  const lab = useLab();
  const s = lab.server;
  const [node, setNode] = useState("Users");
  const [ouName, setOuName] = useState("");
  const [grp, setGrp] = useState("");
  const [nu, setNu] = useState({ first: "", last: "", logon: "", pw: "", pw2: "", must: true, never: false, disabled: false });
  const [msg, setMsg] = useState<{ tone: "pass" | "fault"; text: string } | null>(null);
  if (!s.isDomainController) return <NeedDc what="Active Directory Users and Computers" />;

  const containers = ["Builtin", "Computers", "Domain Controllers", "Users", ...s.ous];
  const isOu = s.ous.includes(node);
  const users = s.users.filter((u) => u.ou === node);
  const pol = s.passwordPolicy;

  const addUser = () => {
    const logon = nu.logon.trim();
    if (!nu.first.trim() || !/^[a-z0-9._-]{1,20}$/i.test(logon)) return setMsg({ tone: "fault", text: "Enter first name and a valid user logon name (max 20 chars)." });
    if (s.users.some((u) => u.username.toLowerCase() === logon.toLowerCase())) return setMsg({ tone: "fault", text: "The user logon name you have chosen is already in use in this enterprise." });
    if (nu.pw !== nu.pw2) return setMsg({ tone: "fault", text: "The passwords do not match." });
    if (nu.pw.length < pol.minLength || (pol.complexity && !(/[A-Z]/.test(nu.pw) && /[a-z]/.test(nu.pw) && /\d/.test(nu.pw)))) return setMsg({ tone: "fault", text: `Windows cannot set the password for ${logon} because: The password does not meet the length, complexity, or history requirement of the domain. (min ${pol.minLength}, complexity ${pol.complexity ? "on" : "off"})` });
    lab.update((d) => {
      d.server.users.push({ username: logon, firstName: nu.first.trim(), lastName: nu.last.trim(), ou: node, password: nu.pw, mustChangePassword: nu.must, passwordNeverExpires: nu.never, enabled: !nu.disabled });
      d.server.groups.find((g) => g.name === "Domain Users")?.members.push(logon);
    });
    setNu({ first: "", last: "", logon: "", pw: "", pw2: "", must: true, never: false, disabled: false });
    setMsg({ tone: "pass", text: `Created ${logon}@${s.domainName} in ${node}.` });
  };

  const tree = (
    <>
      <TreeItem label={s.domainName} icon={<Server size={12} />} />
      {containers.map((c) => <TreeItem key={c} depth={1} label={c} active={node === c} onClick={() => setNode(c)} icon={<Folder size={12} className={s.ous.includes(c) ? "text-accent" : ""} />} />)}
    </>
  );

  return (
    <Mmc tree={tree}>
      <div className="space-y-3 text-xs">
        <WinSection title={`New Organizational Unit in ${s.domainName}`}>
          <div className="flex gap-2"><WinInput mono={false} value={ouName} onChange={setOuName} placeholder="CSS-Trainees" /><WinBtn primary onClick={() => { const v = ouName.trim(); if (!v || containers.includes(v)) return; lab.update((d) => { d.server.ous.push(v); d.server.groups.push({ name: v, members: [] }); }); setOuName(""); setNode(v); }}>Create OU</WinBtn></div>
          <WinCheck checked onChange={() => {}} label="Protect container from accidental deletion" />
        </WinSection>
        {node === "Computers" && <WinTable head={["Name", "Type"]} rows={lab.machines.client.domain ? [[<span key="c" className="flex items-center gap-1"><Monitor size={12} />{lab.machines.client.hostname}</span>, "Computer"]] : []} />}
        {node === "Domain Controllers" && <WinTable head={["Name", "DC Type"]} rows={[[lab.machines.server.hostname, "GC"]]} />}
        {(node === "Users" || isOu) && (
          <>
            <WinTable head={["Name", "Logon", "Type", "Status", ""]} rows={[
              ...(node === "Users" ? [["Administrator", "Administrator", "User", <Badge key="a" tone="pass">Enabled</Badge>, ""], ["Domain Users", "", "Security Group", "", ""]] : []),
              ...s.groups.filter((g) => isOu && g.name === node).map((g) => [<span key="g" className="flex items-center gap-1"><Users size={12} />{g.name}</span>, "", "Security Group", `${g.members.length} members`, ""]),
              ...users.map((u) => [<span key="u" className="flex items-center gap-1"><User size={12} />{u.firstName} {u.lastName}</span>, <span key="l" className="font-mono">{u.username}</span>, "User", u.enabled ? <Badge key="e" tone="pass">Enabled</Badge> : <Badge key="e" tone="fault">Disabled</Badge>,
                <span key="x" className="flex gap-1"><WinBtn onClick={() => lab.update((d) => { const x = d.server.users.find((y) => y.username === u.username)!; x.enabled = !x.enabled; })}>{u.enabled ? "Disable" : "Enable"}</WinBtn><WinBtn danger onClick={() => lab.update((d) => { d.server.users = d.server.users.filter((y) => y.username !== u.username); })}>Delete</WinBtn></span>]),
            ]} />
            <WinSection title={`New Object — User (in ${node})`}>
              <div className="grid gap-x-3 sm:grid-cols-2">
                <WinRow label="First name"><WinInput mono={false} value={nu.first} onChange={(v) => setNu({ ...nu, first: v })} /></WinRow>
                <WinRow label="Last name"><WinInput mono={false} value={nu.last} onChange={(v) => setNu({ ...nu, last: v })} /></WinRow>
                <WinRow label="User logon name"><WinInput value={nu.logon} onChange={(v) => setNu({ ...nu, logon: v })} placeholder="jdelacruz" /></WinRow>
                <div className="self-center font-mono text-muted">@{s.domainName}</div>
                <WinRow label="Password"><WinInput type="password" value={nu.pw} onChange={(v) => setNu({ ...nu, pw: v })} /></WinRow>
                <WinRow label="Confirm password"><WinInput type="password" value={nu.pw2} onChange={(v) => setNu({ ...nu, pw2: v })} /></WinRow>
              </div>
              <WinCheck checked={nu.must} onChange={(v) => setNu({ ...nu, must: v })} label="User must change password at next logon" />
              <WinCheck checked={nu.never} onChange={(v) => setNu({ ...nu, never: v })} label="Password never expires" />
              <WinCheck checked={nu.disabled} onChange={(v) => setNu({ ...nu, disabled: v })} label="Account is disabled" />
              <div className="mt-1 flex justify-end"><WinBtn primary onClick={addUser}>Finish</WinBtn></div>
            </WinSection>
          </>
        )}
        {isOu && (
          <WinSection title={`Security group "${node}" members`}>
            <div className="flex flex-wrap gap-2">
              <select className="h-7 rounded-sm border border-slate-300 px-1" value={grp} onChange={(e) => setGrp(e.target.value)}>
                <option value="">Add member…</option>
                {s.users.map((u) => <option key={u.username}>{u.username}</option>)}
              </select>
              <WinBtn onClick={() => grp && lab.update((d) => { const g = d.server.groups.find((x) => x.name === node); if (g && !g.members.includes(grp)) g.members.push(grp); })}>Add</WinBtn>
              <span className="self-center font-mono text-muted">{s.groups.find((g) => g.name === node)?.members.join(", ") || "(OU users are members automatically)"}</span>
            </div>
          </WinSection>
        )}
        {msg && <WinMsg tone={msg.tone}>{msg.text}</WinMsg>}
      </div>
    </Mmc>
  );
}

// ─── DNS Manager ────────────────────────────────────────────────────────────
export function DnsManagerApp(_: VosAppProps) {
  const lab = useLab();
  const [name, setName] = useState("");
  const [ip, setIp] = useState("");
  if (!lab.server.roles.DNS) return <div className="p-4"><WinMsg tone="warn">DNS Server role is not installed.</WinMsg></div>;
  const z = lab.server.dnsZones[0];
  return (
    <div className="scroll-thin h-full space-y-3 overflow-auto bg-canvas p-3 text-xs">
      <WinMsg tone={lab.machines.server.services["DNS Server"] === "Running" ? "pass" : "fault"}>DNS Server service: {lab.machines.server.services["DNS Server"]}{" "}
        <button className="underline" onClick={() => lab.update((d) => { d.machines.server.services["DNS Server"] = d.machines.server.services["DNS Server"] === "Running" ? "Stopped" : "Running"; })}>{lab.machines.server.services["DNS Server"] === "Running" ? "Stop" : "Start"}</button></WinMsg>
      {!z ? <WinMsg>No Forward Lookup Zones. A zone is created automatically when you promote the server to a domain controller.</WinMsg> : (
        <WinSection title={`Forward Lookup Zones ▸ ${z.name}`}>
          <WinTable head={["Name", "Type", "Data"]} rows={[...z.records.map((r) => [r.name === "@" ? "(same as parent folder)" : r.name, r.type, <span key="d" className="font-mono">{r.value}</span>]), ...(lab.machines.client.domain === z.name ? [[lab.machines.client.hostname.toLowerCase(), "A (dynamic)", <span key="d" className="font-mono">registered</span>]] : [])]} />
          <div className="mt-2 flex flex-wrap gap-2"><WinInput value={name} onChange={setName} placeholder="host" /><WinInput value={ip} onChange={setIp} placeholder="192.168.10.x" /><WinBtn primary onClick={() => { if (!name || !isValidIp(ip)) return; lab.update((d) => { d.server.dnsZones[0].records.push({ name: name.toLowerCase(), type: "A", value: ip }); }); setName(""); setIp(""); }}>New Host (A)</WinBtn></div>
        </WinSection>
      )}
    </div>
  );
}

// ─── Group Policy Management ────────────────────────────────────────────────
export function GpmcApp(_: VosAppProps) {
  const lab = useLab();
  const s = lab.server;
  const [sel, setSel] = useState<string | null>(s.gpos[0]?.name ?? null);
  const [newName, setNewName] = useState("");
  const [linkTo, setLinkTo] = useState("");
  if (!s.isDomainController) return <NeedDc what="Group Policy Management" />;
  const g = s.gpos.find((x) => x.name === sel);
  const patch = (fn: (x: NonNullable<typeof g>) => void) => lab.update((d) => { const x = d.server.gpos.find((y) => y.name === sel); if (x) fn(x); });
  const targets = [s.domainName!, ...s.ous];

  const tree = (
    <>
      <TreeItem label={`Forest: ${s.domainName}`} />
      <TreeItem depth={1} label={s.domainName} />
      <TreeItem depth={2} label="Default Domain Policy" icon={<FileCog size={12} />} />
      {s.ous.map((ou) => <TreeItem key={ou} depth={2} label={ou} icon={<Folder size={12} className="text-accent" />} />)}
      <TreeItem depth={1} label="Group Policy Objects" />
      {s.gpos.map((x) => <TreeItem key={x.name} depth={2} label={`${x.name}${x.linkedTo ? ` → ${x.linkedTo}` : ""}`} active={sel === x.name} onClick={() => setSel(x.name)} icon={<FileCog size={12} />} />)}
    </>
  );

  return (
    <Mmc tree={tree}>
      <div className="space-y-3 text-xs">
        <WinSection title="Create a GPO in this domain, and Link it here…">
          <div className="flex flex-wrap gap-2">
            <WinInput mono={false} value={newName} onChange={setNewName} placeholder="CSS Folder Redirection" />
            <select className="h-7 rounded-sm border border-slate-300 px-1" value={linkTo} onChange={(e) => setLinkTo(e.target.value)}><option value="">Link to…</option>{targets.map((t) => <option key={t}>{t}</option>)}</select>
            <WinBtn primary onClick={() => { const n = newName.trim(); if (!n || s.gpos.some((x) => x.name === n)) return; lab.update((d) => { d.server.gpos.push({ name: n, linkedTo: linkTo || null, enabled: true, folderRedirection: { desktop: null, documents: null } }); }); setSel(n); setNewName(""); }}>Create</WinBtn>
          </div>
        </WinSection>
        {g && (
          <>
            <WinSection title={`GPO: ${g.name}`}>
              <WinRow label="Linked to">
                <select className="h-7 rounded-sm border border-slate-300 px-1" value={g.linkedTo ?? ""} onChange={(e) => patch((x) => { x.linkedTo = e.target.value || null; })}><option value="">(not linked)</option>{targets.map((t) => <option key={t}>{t}</option>)}</select>
              </WinRow>
              <WinCheck checked={g.enabled} onChange={(v) => patch((x) => { x.enabled = v; })} label="Link Enabled" />
              <div className="mt-1"><WinBtn danger onClick={() => { lab.update((d) => { d.server.gpos = d.server.gpos.filter((x) => x.name !== g.name); }); setSel(null); }}>Delete GPO</WinBtn></div>
            </WinSection>
            <WinSection title="Group Policy Management Editor ▸ User Configuration ▸ Policies ▸ Windows Settings ▸ Folder Redirection">
              {(["desktop", "documents"] as const).map((f) => (
                <FolderRedirect key={f} label={f === "desktop" ? "Desktop" : "Documents"} value={g.folderRedirection[f]} host={lab.machines.server.hostname} share={lab.machines.server.shares[0]?.name ?? "RedirectedFolders"} onChange={(v) => patch((x) => { x.folderRedirection[f] = v; })} />
              ))}
            </WinSection>
          </>
        )}
        <WinSection title="Default Domain Policy ▸ Computer Configuration ▸ Account Policies ▸ Password Policy">
          <WinRow label="Minimum password length"><WinInput value={String(s.passwordPolicy.minLength)} onChange={(v) => lab.update((d) => { d.server.passwordPolicy.minLength = Math.max(0, Math.min(14, Number(v) || 0)); })} /></WinRow>
          <WinRow label="Maximum password age (days)"><WinInput value={String(s.passwordPolicy.maxAgeDays)} onChange={(v) => lab.update((d) => { d.server.passwordPolicy.maxAgeDays = Number(v) || 0; })} /></WinRow>
          <WinRow label="Account lockout threshold"><WinInput value={String(s.passwordPolicy.lockoutThreshold)} onChange={(v) => lab.update((d) => { d.server.passwordPolicy.lockoutThreshold = Number(v) || 0; })} /></WinRow>
          <WinCheck checked={s.passwordPolicy.complexity} onChange={(v) => lab.update((d) => { d.server.passwordPolicy.complexity = v; })} label="Password must meet complexity requirements" />
        </WinSection>
      </div>
    </Mmc>
  );
}

function FolderRedirect({ label, value, onChange, host, share }: { label: string; value: string | null; onChange: (v: string | null) => void; host: string; share: string }) {
  const [root, setRoot] = useState(value ? value.replace(/\\%USERNAME%.*$/i, "") : `\\\\${host}\\${share}`);
  return (
    <div className="mb-2 rounded border border-line p-2">
      <div className="mb-1 font-semibold">{label} Properties {value ? <Badge tone="pass">Redirected</Badge> : <Badge>Not configured</Badge>}</div>
      <WinRow label="Setting">Basic – Redirect everyone&apos;s folder to the same location</WinRow>
      <WinRow label="Target folder location">Create a folder for each user under the root path</WinRow>
      <WinRow label="Root Path"><WinInput value={root} onChange={setRoot} /></WinRow>
      <div className="font-mono text-[11px] text-muted">e.g. {root}\%USERNAME%\{label}</div>
      <div className="mt-1 flex gap-2"><WinBtn primary onClick={() => onChange(`${root.replace(/\\$/, "")}\\%USERNAME%`)}>Apply</WinBtn>{value && <WinBtn onClick={() => onChange(null)}>Not configured</WinBtn>}</div>
    </div>
  );
}
