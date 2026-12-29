"use client";
// COC 2 Stations 4 & 5: Wireless Router Web Admin UI + Client IPv4 & Folder Sharing Lab
import { useState } from "react";
import { Globe, Lock, CheckCircle2, XCircle, Terminal } from "lucide-react";
import { useLab } from "@/lib/store/lab";
import { ipInRange, ipToInt, isValidIp, isValidMask, sameSubnet } from "@/lib/sim/net";
import { useCoc2ClientTarget, useCoc2RouterTarget } from "@/lib/content/hooks";
import type { AssessmentApi } from "@/lib/assessment";
import type { ShareLevel } from "@/lib/sim/types";
import { Badge, Button, Card, Input, Label, Mono, Select, Toggle } from "@/components/ui";
import { useToast } from "@/components/ui/Toast";

// ─── Station 4: Simulated Wireless Router Admin UI (192.168.0.1 / 192.168.1.1)
export function RouterStation({ a }: { a: AssessmentApi }) {
  const lab = useLab();
  const r = lab.router;
  const target = useCoc2RouterTarget();
  const toast = useToast();

  const [urlIp, setUrlIp] = useState(r.adminIp);
  const [connected, setConnected] = useState(true);
  const [authed, setAuthed] = useState(false);
  const [pwInput, setPwInput] = useState("admin");
  const [sec, setSec] = useState<"wan" | "lan" | "dhcp" | "wireless" | "mac">("wan");
  const [macInput, setMacInput] = useState(lab.machines.client.nic.mac);
  const [macLabel, setMacLabel] = useState("PC-CLIENT01");

  const connectUrl = () => {
    const clean = urlIp.replace(/^https?:\/\//, "").replace(/\/.*$/, "").trim();
    setConnected(clean === r.adminIp || clean === r.lanIp);
  };

  const checks = {
    wan: r.wanType === target.wanType,
    lan: r.lanIp === target.lanIp && r.lanMask === target.lanMask,
    dhcp: r.dhcpEnabled && r.poolStart === target.poolStart && r.poolEnd === target.poolEnd && sameSubnet(r.lanIp, r.poolStart, r.lanMask) && ipToInt(r.poolStart) <= ipToInt(r.poolEnd),
    wireless: r.ssid === target.ssid && r.security === target.security && r.psk === target.psk && Number(r.channel) === Number(target.channel),
    mac: r.macFilter.enabled && r.macFilter.mode === "allow" && target.macAllow.every((m) => r.macFilter.list.some((x) => x.mac.toUpperCase() === m.mac.toUpperCase())),
  };

  const saveAndGrade = () => {
    lab.update((d) => { d.router.saved = true; d.router.adminIp = d.router.lanIp; });
    setUrlIp(r.lanIp);
    a.logStep("coc2.router.wan", checks.wan, { wanType: r.wanType });
    a.logStep("coc2.router.lan", checks.lan, { lanIp: r.lanIp, lanMask: r.lanMask });
    a.logStep("coc2.router.dhcp", checks.dhcp, { pool: `${r.poolStart}-${r.poolEnd}` });
    a.logStep("coc2.router.wireless", checks.wireless, { ssid: r.ssid, security: r.security, channel: r.channel });
    a.logStep("coc2.router.mac", checks.mac, { list: r.macFilter.list });
    const passed = Object.values(checks).filter(Boolean).length;
    toast({ tone: passed === 5 ? "pass" : "info", title: `Router Config Saved (${passed}/5 targets matched)` });
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
      <div className="overflow-hidden rounded-lg border border-line bg-white elev-1">
        {/* Browser Address Bar */}
        <div className="flex items-center gap-2 border-b border-line bg-slate-100 px-3 py-2 text-xs">
          <Globe size={14} className="text-muted" />
          <input value={urlIp} onChange={(e) => setUrlIp(e.target.value)} onKeyDown={(e) => e.key === "Enter" && connectUrl()} className="h-7 flex-1 rounded border border-line bg-white px-2.5 font-mono text-xs" placeholder="192.168.0.1" />
          <Button size="sm" variant="secondary" onClick={connectUrl}>Go</Button>
        </div>

        {!connected ? (
          <div className="p-10 text-center text-xs text-muted">
            <div className="text-sm font-semibold text-ink">This site can&apos;t be reached</div>
            <div className="mt-1 font-mono">{urlIp} took too long to respond. Current router LAN IP is {r.adminIp}.</div>
          </div>
        ) : !authed ? (
          <div className="mx-auto max-w-xs space-y-3 p-8 text-xs">
            <div className="flex items-center gap-2 text-sm font-semibold"><Lock size={15} className="text-accent" /> Gigabit Wireless Router Login</div>
            <div className="text-muted">Default password: <Mono>admin</Mono></div>
            <Input type="password" value={pwInput} onChange={(e) => setPwInput(e.target.value)} />
            <Button className="w-full" onClick={() => (pwInput === r.adminPassword ? setAuthed(true) : toast({ tone: "fault", title: "Wrong admin password" }))}>Log In</Button>
          </div>
        ) : (
          <div className="grid min-h-[380px] md:grid-cols-[180px_1fr]">
            <nav className="flex gap-1 overflow-x-auto border-b border-line bg-canvas p-2 text-xs md:flex-col md:border-b-0 md:border-r">
              {([
                ["wan", "WAN Settings"],
                ["lan", "LAN IP & Subnet"],
                ["dhcp", "DHCP Server"],
                ["wireless", "Wireless & WPA2"],
                ["mac", "MAC Filtering"],
              ] as const).map(([id, lbl]) => (
                <button key={id} onClick={() => setSec(id)} className={`whitespace-nowrap rounded px-2.5 py-1.5 text-left font-medium ${sec === id ? "bg-accent text-white" : "hover:bg-slate-200/60"}`}>{lbl}</button>
              ))}
            </nav>

            <div className="space-y-3 p-4 text-xs">
              {sec === "wan" && (
                <>
                  <Label required>WAN Connection Type</Label>
                  <Select value={r.wanType} onChange={(e) => lab.update((d) => { d.router.wanType = e.target.value as typeof r.wanType; })}>
                    <option value="DHCP">Dynamic IP (DHCP)</option>
                    <option value="Static IP">Static IP</option>
                    <option value="PPPoE">PPPoE</option>
                  </Select>
                </>
              )}

              {sec === "lan" && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div><Label required>LAN IPv4 Address</Label><Input mono value={r.lanIp} invalid={!isValidIp(r.lanIp)} onChange={(e) => lab.update((d) => { d.router.lanIp = e.target.value; })} /></div>
                  <div><Label required>Subnet Mask</Label><Input mono value={r.lanMask} invalid={!isValidMask(r.lanMask)} onChange={(e) => lab.update((d) => { d.router.lanMask = e.target.value; })} /></div>
                </div>
              )}

              {sec === "dhcp" && (
                <div className="space-y-3">
                  <Toggle checked={r.dhcpEnabled} onChange={(v) => lab.update((d) => { d.router.dhcpEnabled = v; })} label="Enable DHCP Server" />
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div><Label required>Start IP Address</Label><Input mono value={r.poolStart} onChange={(e) => lab.update((d) => { d.router.poolStart = e.target.value; })} /></div>
                    <div><Label required>End IP Address</Label><Input mono value={r.poolEnd} onChange={(e) => lab.update((d) => { d.router.poolEnd = e.target.value; })} /></div>
                  </div>
                </div>
              )}

              {sec === "wireless" && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="sm:col-span-2"><Label required>Wireless Network Name (SSID)</Label><Input mono value={r.ssid} onChange={(e) => lab.update((d) => { d.router.ssid = e.target.value; })} /></div>
                  <div>
                    <Label required>Security Mode</Label>
                    <Select value={r.security} onChange={(e) => lab.update((d) => { d.router.security = e.target.value as typeof r.security; })}>
                      <option value="None">Disable Wireless Security</option>
                      <option value="WPA-PSK">WPA-PSK</option>
                      <option value="WPA2-PSK">WPA2-PSK (AES Recommended)</option>
                      <option value="WPA2/WPA3">WPA2/WPA3-Personal</option>
                    </Select>
                  </div>
                  <div>
                    <Label required>Channel</Label>
                    <Select value={String(r.channel)} onChange={(e) => lab.update((d) => { d.router.channel = e.target.value === "Auto" ? "Auto" : Number(e.target.value); })}>
                      <option value="Auto">Auto</option>
                      {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((c) => <option key={c} value={c}>Channel {c}</option>)}
                    </Select>
                  </div>
                  <div className="sm:col-span-2"><Label required>Wireless Password (PSK ≥ 8 chars)</Label><Input mono value={r.psk} onChange={(e) => lab.update((d) => { d.router.psk = e.target.value; })} /></div>
                </div>
              )}

              {sec === "mac" && (
                <div className="space-y-3">
                  <Toggle checked={r.macFilter.enabled} onChange={(v) => lab.update((d) => { d.router.macFilter.enabled = v; })} label="Enable Wireless MAC Filtering" />
                  <div>
                    <Label required>Filtering Rule</Label>
                    <Select value={r.macFilter.mode} onChange={(e) => lab.update((d) => { d.router.macFilter.mode = e.target.value as "allow" | "deny"; })}>
                      <option value="allow">Allow stations specified by any enabled entries in the list</option>
                      <option value="deny">Deny stations specified by any enabled entries in the list</option>
                    </Select>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Input mono value={macInput} onChange={(e) => setMacInput(e.target.value)} placeholder="00-15-5D-0A-01-14" className="flex-1" />
                    <Input value={macLabel} onChange={(e) => setMacLabel(e.target.value)} placeholder="Description" className="w-36" />
                    <Button size="sm" variant="secondary" onClick={() => lab.update((d) => { d.router.macFilter.list = d.router.macFilter.list.filter((x) => x.mac !== macInput).concat({ mac: macInput.trim().toUpperCase(), label: macLabel }); })}>Add MAC</Button>
                  </div>
                  <ul className="divide-y divide-line rounded border border-line">
                    {r.macFilter.list.map((m) => (
                      <li key={m.mac} className="flex items-center justify-between px-2.5 py-1.5 font-mono">
                        <span>{m.mac} ({m.label})</span>
                        <button className="text-fault" onClick={() => lab.update((d) => { d.router.macFilter.list = d.router.macFilter.list.filter((x) => x.mac !== m.mac); })}>Remove</button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="border-t border-line pt-3 text-right">
                <Button size="sm" onClick={saveAndGrade}>Save & Apply Router Settings</Button>
              </div>
            </div>
          </div>
        )}
      </div>

      <Card title="Router Target Job Sheet" subtitle="Match these specs & click Save">
        <ul className="space-y-2 text-xs">
          {([
            ["WAN Type", target.wanType, checks.wan],
            ["LAN IP / Mask", `${target.lanIp} / ${target.lanMask}`, checks.lan],
            ["DHCP Pool", `${target.poolStart} – ${target.poolEnd}`, checks.dhcp],
            ["SSID / Channel", `${target.ssid} · Ch ${target.channel}`, checks.wireless],
            ["WPA2-PSK", `${target.security} · ${target.psk}`, checks.wireless],
            ["MAC Whitelist", target.macAllow.map((m) => m.mac).join(", "), checks.mac],
          ] as const).map(([k, v, ok]) => (
            <li key={k} className="flex items-center justify-between gap-2 border-b border-line pb-1.5 last:border-0">
              <div><div className="text-muted">{k}</div><Mono>{v}</Mono></div>
              {ok ? <CheckCircle2 size={15} className="text-pass" /> : <XCircle size={15} className="text-slate-300" />}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

// ─── Station 5: Client IPv4, Network Profile & Shared Folder Permissions ────
interface Coc2ClientState {
  ip: string;
  mask: string;
  gateway: string;
  dns1: string;
  dns2: string;
  profile: "Public" | "Private" | "Domain";
  discovery: boolean;
  filePrinter: boolean;
  shareName: string;
  sharePrincipal: string;
  shareLevel: ShareLevel;
}

export function ClientNetStation({ a }: { a: AssessmentApi }) {
  const lab = useLab();
  const target = useCoc2ClientTarget();
  const rTarget = useCoc2RouterTarget();
  const toast = useToast();

  const saved = lab.scratch["coc2.client"] as Coc2ClientState | undefined;
  const [st, setSt] = useState<Coc2ClientState>(saved ?? {
    ip: "", mask: "255.255.255.0", gateway: "", dns1: "", dns2: "",
    profile: "Public", discovery: false, filePrinter: false,
    shareName: "", sharePrincipal: "Everyone", shareLevel: "Read",
  });
  const [pingLog, setPingLog] = useState<string[]>([]);

  const patch = (p: Partial<Coc2ClientState>) => {
    const next = { ...st, ...p };
    setSt(next);
    lab.update((d) => { d.scratch["coc2.client"] = next; });
  };

  const verify = () => {
    const ipOk = st.ip === target.ip && st.mask === target.mask && st.gateway === target.gateway && st.dns1 === target.dns1 && !ipInRange(st.ip, lab.router.poolStart, lab.router.poolEnd);
    const shSetOk = st.profile === target.networkProfile && st.discovery && st.filePrinter;
    const folderOk = st.shareName.trim().toLowerCase() === target.shareName.toLowerCase() && st.sharePrincipal === target.sharePrincipal && (st.shareLevel === target.shareLevel || st.shareLevel === "Full Control");

    a.logStep("coc2.client.ipv4", ipOk, { ip: st.ip, mask: st.mask, gateway: st.gateway, dns1: st.dns1 });
    a.logStep("coc2.client.sharing", shSetOk, { profile: st.profile, discovery: st.discovery, filePrinter: st.filePrinter });
    a.logStep("coc2.client.share", folderOk, { shareName: st.shareName, level: st.shareLevel });

    toast({ tone: ipOk && shSetOk && folderOk ? "pass" : "info", title: `Client Network Verified (${[ipOk, shSetOk, folderOk].filter(Boolean).length}/3 passed)` });
  };

  const runPing = () => {
    const gw = lab.router.lanIp || rTarget.lanIp;
    const ok = isValidIp(st.ip) && isValidMask(st.mask) && sameSubnet(st.ip, gw, st.mask);
    setPingLog(ok ? [`Pinging ${gw} with 32 bytes of data:`, `Reply from ${gw}: bytes=32 time=1ms TTL=64`, `Reply from ${gw}: bytes=32 time=1ms TTL=64`, "Packets: Sent = 2, Received = 2, Lost = 0 (0% loss)"] : [`Pinging ${gw} with 32 bytes of data:`, "PING: transmit failed. General failure / Destination host unreachable."]);
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
      <div className="space-y-4">
        <Card title="Ethernet Adapter — Internet Protocol Version 4 (TCP/IPv4)">
          <div className="grid gap-3 text-xs sm:grid-cols-2">
            <div><Label required>Static IPv4 Address</Label><Input mono value={st.ip} onChange={(e) => patch({ ip: e.target.value })} placeholder={target.ip} /></div>
            <div><Label required>Subnet Mask</Label><Input mono value={st.mask} onChange={(e) => patch({ mask: e.target.value })} placeholder={target.mask} /></div>
            <div><Label required>Default Gateway</Label><Input mono value={st.gateway} onChange={(e) => patch({ gateway: e.target.value })} placeholder={target.gateway} /></div>
            <div><Label required>Preferred DNS Server</Label><Input mono value={st.dns1} onChange={(e) => patch({ dns1: e.target.value })} placeholder={target.dns1} /></div>
            <div><Label>Alternate DNS Server</Label><Input mono value={st.dns2} onChange={(e) => patch({ dns2: e.target.value })} placeholder={target.dns2} /></div>
          </div>
        </Card>

        <Card title="Network Profile, Advanced Sharing & Shared Folder Permissions">
          <div className="space-y-3 text-xs">
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <Label required>Network Profile</Label>
                <Select value={st.profile} onChange={(e) => patch({ profile: e.target.value as Coc2ClientState["profile"] })}>
                  <option value="Public">Public</option>
                  <option value="Private">Private</option>
                  <option value="Domain">Domain</option>
                </Select>
              </div>
              <div className="flex items-end"><Toggle checked={st.discovery} onChange={(v) => patch({ discovery: v })} label="Network Discovery" /></div>
              <div className="flex items-end"><Toggle checked={st.filePrinter} onChange={(v) => patch({ filePrinter: v })} label="File & Printer Sharing" /></div>
            </div>

            <div className="grid gap-3 border-t border-line pt-3 sm:grid-cols-3">
              <div><Label required>Shared Folder Name</Label><Input mono value={st.shareName} onChange={(e) => patch({ shareName: e.target.value })} placeholder={target.shareName} /></div>
              <div>
                <Label required>Principal</Label>
                <Select value={st.sharePrincipal} onChange={(e) => patch({ sharePrincipal: e.target.value })}>
                  <option>Everyone</option>
                  <option>Authenticated Users</option>
                </Select>
              </div>
              <div>
                <Label required>Share Permission</Label>
                <Select value={st.shareLevel} onChange={(e) => patch({ shareLevel: e.target.value as ShareLevel })}>
                  <option value="Read">Read</option>
                  <option value="Change">Change (Read/Write)</option>
                  <option value="Full Control">Full Control</option>
                </Select>
              </div>
            </div>

            <div className="flex flex-wrap justify-between gap-2 pt-2">
              <Button size="sm" variant="secondary" onClick={runPing}><Terminal size={13} /> Test Ping Router ({lab.router.lanIp})</Button>
              <Button size="sm" onClick={verify}>Apply & Record Client PEC</Button>
            </div>
            {pingLog.length > 0 && (
              <div className="rounded bg-ink p-2.5 font-mono text-[11px] text-slate-200">{pingLog.map((l, i) => <div key={i}>{l}</div>)}</div>
            )}
          </div>
        </Card>
      </div>

      <Card title="Client Target Job Sheet">
        <div className="space-y-2 text-xs">
          <div><span className="text-muted">Static IP:</span> <Mono>{target.ip}</Mono> (outside DHCP pool)</div>
          <div><span className="text-muted">Subnet Mask:</span> <Mono>{target.mask}</Mono></div>
          <div><span className="text-muted">Default Gateway:</span> <Mono>{target.gateway}</Mono></div>
          <div><span className="text-muted">DNS Servers:</span> <Mono>{target.dns1}, {target.dns2}</Mono></div>
          <div><span className="text-muted">Network Profile:</span> <Badge tone="accent">{target.networkProfile}</Badge></div>
          <div><span className="text-muted">Discovery & Sharing:</span> <b>Enabled</b></div>
          <div><span className="text-muted">Folder Share:</span> <Mono>{target.shareName}</Mono> ({target.sharePrincipal}: {target.shareLevel})</div>
        </div>
      </Card>
    </div>
  );
}
