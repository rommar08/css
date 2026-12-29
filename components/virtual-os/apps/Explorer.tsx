"use client";
import { useState } from "react";
import { Folder, HardDrive, Printer } from "lucide-react";
import type { VosAppProps } from "../types";
import { useLab } from "@/lib/store/lab";
import { ping, effectiveIp, shareAccess } from "@/lib/sim/net";
import { WinBtn, WinInput, WinMsg, WinSection } from "../ui";

function currentUser(u: string) {
  return u.includes("\\") ? u.split("\\")[1] : u;
}

export function ExplorerApp({ machine }: VosAppProps) {
  const lab = useLab();
  const m = lab.machines[machine];
  const [path, setPath] = useState("");
  const [res, setRes] = useState<{ tone: "pass" | "fault"; text: string } | null>(null);
  const user = currentUser(m.loggedInUser);

  const open = (write: boolean) => {
    const mt = path.trim().match(/^\\\\([^\\]+)\\([^\\]+)/);
    if (!mt) return setRes({ tone: "fault", text: `Windows can't find '${path}'. Check the spelling and try again.` });
    const host = mt[1].toLowerCase();
    const srv = lab.machines.server.hostname.toLowerCase();
    if (host !== srv && host !== effectiveIp(lab, "server").ip && host !== `${srv}.${lab.server.domainName}`) return setRes({ tone: "fault", text: `Windows cannot access ${path}\nThe network path was not found. (0x80070035)` });
    const r = shareAccess(lab, machine === "server" ? "Administrator" : user, mt[2], write, machine);
    setRes(r.ok ? { tone: "pass", text: write ? `Created "test-${user}.txt" in ${path}` : `Opened ${path} — access level: ${["None", "Read", "Change/Modify", "Full Control"][r.level]}` } : { tone: "fault", text: r.error! });
  };

  return (
    <div className="scroll-thin h-full space-y-3 overflow-auto bg-canvas p-3 text-xs">
      <div className="flex gap-2"><WinInput value={path} onChange={setPath} placeholder={`\\\\${lab.machines.server.hostname}\\${lab.machines.server.shares[0]?.name ?? "Share"}`} /><WinBtn primary onClick={() => open(false)}>Go</WinBtn><WinBtn onClick={() => open(true)}>Write test</WinBtn></div>
      {res && <WinMsg tone={res.tone}>{res.text}</WinMsg>}
      <WinSection title="Quick access">
        <div className="grid gap-2 sm:grid-cols-2">
          {(["Desktop", "Documents"] as const).map((f) => {
            const r = m.redirectedFolders.find((x) => x.folder === f);
            return <div key={f} className="flex items-center gap-2 rounded border border-line p-2"><Folder size={16} className="text-accent" /><div className="min-w-0"><div className="font-medium">{f}</div><div className="truncate font-mono text-[11px] text-muted">{r ? r.target + "\\" + f : `C:\\Users\\${user}\\${f}`}</div></div></div>;
          })}
        </div>
      </WinSection>
      <WinSection title="This PC">
        <div className="grid gap-2 sm:grid-cols-2">
          {["Local Disk (C:)", "Data (D:)"].map((d) => <div key={d} className="flex items-center gap-2 rounded border border-line p-2"><HardDrive size={16} className="text-muted" />{d}</div>)}
        </div>
      </WinSection>
      {machine === "server" && m.shares.length > 0 && (
        <WinSection title="Shared folders on this server">{m.shares.map((s) => <div key={s.name} className="font-mono">\\{m.hostname}\{s.name} → {s.path}</div>)}</WinSection>
      )}
    </div>
  );
}

export function PrintersApp({ machine }: VosAppProps) {
  const lab = useLab();
  const m = lab.machines[machine];
  const shared = lab.server.printers.filter((p) => p.shared);
  const [msg, setMsg] = useState<{ tone: "pass" | "fault"; text: string } | null>(null);
  const reach = () => ping({ ...lab, machines: { ...lab.machines, server: { ...lab.machines.server, firewall: { ...lab.machines.server.firewall, icmpEchoIn: true } } } }, machine, effectiveIp(lab, "server").ip).ok && (!lab.machines.server.firewall.enabled || lab.machines.server.firewall.fileAndPrinterSharing);
  return (
    <div className="scroll-thin h-full space-y-3 overflow-auto bg-canvas p-3 text-xs">
      <WinSection title="Printers & scanners">
        {m.mappedPrinters.length === 0 && <div className="text-muted">No printers installed.</div>}
        {m.mappedPrinters.map((p) => (
          <div key={p} className="flex items-center justify-between border-b border-line py-1.5 last:border-0">
            <span className="flex items-center gap-2"><Printer size={14} /> <span className="font-mono">{p}</span></span>
            <WinBtn onClick={() => setMsg(reach() && lab.machines.server.services.Spooler === "Running" ? { tone: "pass", text: `Test page sent to ${p}. Status: Printed.` } : { tone: "fault", text: "Error – printing. The print spooler on the server is unreachable." })}>Print test page</WinBtn>
          </div>
        ))}
      </WinSection>
      <WinSection title="Add a printer — shared printers on the network">
        {shared.length === 0 && <div className="text-muted">The printer that I want isn&apos;t listed (no shared printers found).</div>}
        {shared.map((p) => {
          const unc = `\\\\${lab.machines.server.hostname}\\${p.shareName}`;
          return (
            <div key={p.name} className="flex items-center justify-between py-1">
              <span className="font-mono">{unc}</span>
              <WinBtn primary disabled={m.mappedPrinters.includes(unc)} onClick={() => { if (!reach()) return setMsg({ tone: "fault", text: "Windows couldn't connect to the printer. Check the printer name and try again." }); lab.update((d) => { d.machines[machine].mappedPrinters.push(unc); }); setMsg({ tone: "pass", text: `You've successfully added ${p.name} on ${lab.machines.server.hostname}.` }); }}>Add device</WinBtn>
            </div>
          );
        })}
      </WinSection>
      {msg && <WinMsg tone={msg.tone}>{msg.text}</WinMsg>}
    </div>
  );
}
