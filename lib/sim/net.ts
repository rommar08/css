// ════════════════════════════════════════════════════════════════════════════
// Network simulation engine — pure functions over LabState.
// Used by the Virtual Command Prompt, Control Panel, Server Manager, COC 2–4.
// ════════════════════════════════════════════════════════════════════════════
import type { DhcpScope, LabState, MachineKey, NtfsRight, ShareLevel } from "./types";

export const ROUTER_LAB_GATEWAY = "192.168.10.254"; // lab router LAN interface on the server segment

// ─── IPv4 helpers ───────────────────────────────────────────────────────────
export function isValidIp(ip: string | null | undefined): ip is string {
  if (!ip) return false;
  const p = ip.trim().split(".");
  return p.length === 4 && p.every((x) => /^\d{1,3}$/.test(x) && Number(x) <= 255);
}
export function ipToInt(ip: string): number {
  return ip.split(".").reduce((a, o) => (a << 8) + Number(o), 0) >>> 0;
}
export function intToIp(n: number): string {
  return [24, 16, 8, 0].map((s) => (n >>> s) & 255).join(".");
}
export function isValidMask(mask: string | null | undefined): boolean {
  if (!isValidIp(mask)) return false;
  const n = ipToInt(mask);
  if (n === 0) return false;
  const inv = ~n >>> 0;
  return ((inv + 1) & inv) === 0;
}
export function maskToCidr(mask: string): number {
  return ipToInt(mask).toString(2).split("").filter((b) => b === "1").length;
}
export function sameSubnet(a: string, b: string, mask: string): boolean {
  if (!isValidIp(a) || !isValidIp(b) || !isValidMask(mask)) return false;
  const m = ipToInt(mask);
  return (ipToInt(a) & m) === (ipToInt(b) & m);
}
export function networkAddress(ip: string, mask: string): string {
  return intToIp((ipToInt(ip) & ipToInt(mask)) >>> 0);
}
export function ipInRange(ip: string, start: string, end: string): boolean {
  if (!isValidIp(ip) || !isValidIp(start) || !isValidIp(end)) return false;
  const n = ipToInt(ip);
  return n >= ipToInt(start) && n <= ipToInt(end);
}
export function isApipa(ip: string | null | undefined) {
  return !!ip && ip.startsWith("169.254.");
}

// ─── Link layer ─────────────────────────────────────────────────────────────
export function linkUp(s: LabState, key: MachineKey): boolean {
  const m = s.machines[key];
  if (!m.powered || !m.nic.enabled || !m.nic.cableConnected) return false;
  if (m.drivers.network !== "ok") return false;
  if (!s.topology.switchPowered) return false;
  return key === "server" ? s.topology.serverToSwitch : s.topology.clientToSwitch;
}

export interface EffectiveIp {
  state: "connected" | "media-disconnected" | "no-driver";
  source: "static" | "dhcp" | "apipa" | "none";
  ip: string;
  mask: string;
  gateway: string;
  dns: string[];
  dhcpServer: string | null;
}

export function effectiveIp(s: LabState, key: MachineKey): EffectiveIp {
  const m = s.machines[key];
  const nic = m.nic;
  if (m.drivers.network !== "ok")
    return { state: "no-driver", source: "none", ip: "", mask: "", gateway: "", dns: [], dhcpServer: null };
  if (!linkUp(s, key))
    return { state: "media-disconnected", source: "none", ip: "", mask: "", gateway: "", dns: [], dhcpServer: null };
  const staticDns = [nic.dns1, nic.dns2].filter(isValidIp);
  if (!nic.dhcp) {
    return {
      state: "connected",
      source: "static",
      ip: nic.ip,
      mask: nic.mask,
      gateway: nic.gateway,
      dns: staticDns,
      dhcpServer: null,
    };
  }
  if (nic.lease) {
    return {
      state: "connected",
      source: "dhcp",
      ip: nic.lease.ip,
      mask: nic.lease.mask,
      gateway: nic.lease.gateway,
      dns: nic.dnsAuto ? nic.lease.dns : staticDns,
      dhcpServer: nic.lease.server,
    };
  }
  return {
    state: "connected",
    source: "apipa",
    ip: nic.apipa,
    mask: "255.255.0.0",
    gateway: "",
    dns: nic.dnsAuto ? [] : staticDns,
    dhcpServer: null,
  };
}

/** Which machine (if any) currently owns an IP address. */
export function machineByIp(s: LabState, ip: string): MachineKey | null {
  for (const k of ["server", "client"] as MachineKey[]) {
    const e = effectiveIp(s, k);
    if (e.state === "connected" && e.ip === ip) return k;
  }
  return null;
}

// ─── DHCP ───────────────────────────────────────────────────────────────────
export type DhcpProblem =
  | "no-link"
  | "server-down"
  | "role-missing"
  | "service-stopped"
  | "not-authorized"
  | "no-scope"
  | "scope-inactive"
  | "server-subnet"
  | null;

export function dhcpServerProblem(s: LabState): DhcpProblem {
  const srv = s.machines.server;
  if (!srv.powered) return "server-down";
  if (!linkUp(s, "server")) return "no-link";
  if (!s.server.roles.DHCP) return "role-missing";
  if (srv.services["DHCP Server"] !== "Running") return "service-stopped";
  if (s.server.isDomainController && !s.server.dhcp.authorized) return "not-authorized";
  if (s.server.dhcp.scopes.length === 0) return "no-scope";
  const scope = s.server.dhcp.scopes.find((sc) => sc.active);
  if (!scope) return "scope-inactive";
  const e = effectiveIp(s, "server");
  if (e.source !== "static" || !sameSubnet(e.ip, scope.start, scope.mask)) return "server-subnet";
  return null;
}

function firstFreeAddress(scope: DhcpScope, taken: string[]): string | null {
  const a = ipToInt(scope.start);
  const b = ipToInt(scope.end);
  for (let n = a; n <= b; n++) {
    const ip = intToIp(n);
    if (scope.exclusions.some((ex) => ipInRange(ip, ex.start, ex.end))) continue;
    if (taken.includes(ip)) continue;
    return ip;
  }
  return null;
}

/** Try to obtain a DHCP lease for `key`. Returns the new lease or null (=> APIPA). */
export function requestLease(s: LabState, key: MachineKey): NonNullable<LabState["machines"]["client"]["nic"]["lease"]> | null {
  if (!linkUp(s, key)) return null;
  if (key === "server") return null; // the server is never its own DHCP client in this lab
  if (dhcpServerProblem(s) !== null) return null;
  const scope = s.server.dhcp.scopes.find((sc) => sc.active)!;
  const srvIp = effectiveIp(s, "server").ip;
  const ip = firstFreeAddress(scope, [srvIp, scope.router]);
  if (!ip) return null;
  return {
    ip,
    mask: scope.mask,
    gateway: scope.router,
    dns: [scope.dns].filter(isValidIp),
    server: srvIp,
    obtainedAt: Date.now(),
  };
}

// ─── ICMP reachability ──────────────────────────────────────────────────────
export interface PingResult {
  ok: boolean;
  reason:
    | "ok"
    | "no-link"
    | "no-ip"
    | "unreachable"
    | "timeout"
    | "firewall"
    | "general-failure"
    | "could-not-find-host";
  ttl: number;
  replyFrom?: string;
}

export function ping(s: LabState, from: MachineKey, target: string): PingResult {
  const src = effectiveIp(s, from);
  if (src.state !== "connected") return { ok: false, reason: "general-failure", ttl: 0 };
  if (target === "127.0.0.1" || target === src.ip) return { ok: true, reason: "ok", ttl: 128 };
  if (!isValidIp(target)) return { ok: false, reason: "could-not-find-host", ttl: 0 };

  const dstKey = machineByIp(s, target);
  const onLink = isValidMask(src.mask) && sameSubnet(src.ip, target, src.mask);

  if (!onLink) {
    // needs default gateway
    if (!isValidIp(src.gateway)) return { ok: false, reason: "unreachable", ttl: 0, replyFrom: src.ip };
    const gwReachable =
      src.gateway === ROUTER_LAB_GATEWAY && s.topology.switchToRouter && sameSubnet(src.ip, src.gateway, src.mask);
    if (!gwReachable) return { ok: false, reason: "timeout", ttl: 0 };
    if (!dstKey) return { ok: false, reason: "timeout", ttl: 0 }; // no internet in the lab
  }
  if (!dstKey) return { ok: false, reason: onLink && isApipa(src.ip) ? "unreachable" : "timeout", ttl: 0, replyFrom: isApipa(src.ip) ? src.ip : undefined };

  const dst = s.machines[dstKey];
  const dstEff = effectiveIp(s, dstKey);
  // Return path: destination must consider the source on-link (or have a gateway).
  const backOnLink = isValidMask(dstEff.mask) && sameSubnet(dstEff.ip, src.ip, dstEff.mask);
  if (!backOnLink && !(isValidIp(dstEff.gateway) && dstEff.gateway === ROUTER_LAB_GATEWAY && s.topology.switchToRouter))
    return { ok: false, reason: "timeout", ttl: 0 };
  if (dst.firewall.enabled && !dst.firewall.icmpEchoIn) return { ok: false, reason: "firewall", ttl: 0 };
  return { ok: true, reason: "ok", ttl: 128, replyFrom: target };
}

// ─── DNS ────────────────────────────────────────────────────────────────────
export function dnsServerUsable(s: LabState, dnsIp: string): boolean {
  const srvEff = effectiveIp(s, "server");
  if (srvEff.state !== "connected" || srvEff.ip !== dnsIp) return false;
  if (!s.server.roles.DNS) return false;
  if (s.machines.server.services["DNS Server"] !== "Running") return false;
  return true;
}

/** Build the authoritative records the DC would serve (zones + dynamic registrations). */
export function zoneLookup(s: LabState, fqdn: string): string | null {
  const name = fqdn.toLowerCase().replace(/\.$/, "");
  for (const z of s.server.dnsZones) {
    const zone = z.name.toLowerCase();
    if (name !== zone && !name.endsWith("." + zone)) continue;
    const host = name === zone ? "@" : name.slice(0, -(zone.length + 1));
    const rec = z.records.find((r) => r.type === "A" && r.name.toLowerCase() === host);
    if (rec) return rec.value;
    // dynamic registration of domain members
    for (const k of ["server", "client"] as MachineKey[]) {
      const m = s.machines[k];
      if (m.hostname.toLowerCase() === host && (k === "server" || m.domain?.toLowerCase() === zone)) {
        const e = effectiveIp(s, k);
        if (e.state === "connected") return e.ip;
      }
    }
  }
  return null;
}

export interface ResolveResult {
  ip: string | null;
  via: "self" | "cache" | "dns" | "netbios" | "literal" | null;
  dnsServer: string | null;
  error: "timeout" | "nxdomain" | "no-dns" | null;
}

export function resolve(s: LabState, from: MachineKey, name: string, opts: { dnsOnly?: boolean } = {}): ResolveResult {
  const n = name.trim().toLowerCase();
  if (isValidIp(n)) return { ip: n, via: "literal", dnsServer: null, error: null };
  const me = s.machines[from];
  const eff = effectiveIp(s, from);
  if (!opts.dnsOnly && (n === me.hostname.toLowerCase() || n === "localhost"))
    return { ip: eff.ip || "127.0.0.1", via: "self", dnsServer: null, error: null };
  if (!opts.dnsOnly) {
    const cached = me.dnsCache.find((c) => c.name === n);
    if (cached) return { ip: cached.ip, via: "cache", dnsServer: null, error: null };
  }
  const servers = eff.dns;
  if (eff.state !== "connected" || servers.length === 0)
    return fallbackNetbios(s, from, n, opts, { ip: null, via: null, dnsServer: null, error: "no-dns" });
  for (const d of servers) {
    if (!dnsServerUsable(s, d)) continue;
    // must be able to reach the DNS server (same subnet or via gateway)
    const srvEff = effectiveIp(s, "server");
    const reach = sameSubnet(eff.ip, srvEff.ip, eff.mask) && sameSubnet(srvEff.ip, eff.ip, srvEff.mask);
    if (!reach) continue;
    const ip = zoneLookup(s, n);
    if (ip) return { ip, via: "dns", dnsServer: d, error: null };
    return fallbackNetbios(s, from, n, opts, { ip: null, via: null, dnsServer: d, error: "nxdomain" });
  }
  return fallbackNetbios(s, from, n, opts, { ip: null, via: null, dnsServer: servers[0] ?? null, error: "timeout" });
}

function fallbackNetbios(s: LabState, from: MachineKey, n: string, opts: { dnsOnly?: boolean }, fail: ResolveResult): ResolveResult {
  if (opts.dnsOnly || n.includes(".")) return fail;
  // LLMNR / NetBIOS broadcast for single-label names on the same subnet
  const eff = effectiveIp(s, from);
  for (const k of ["server", "client"] as MachineKey[]) {
    if (k === from) continue;
    const m = s.machines[k];
    const e = effectiveIp(s, k);
    if (m.hostname.toLowerCase() === n && e.state === "connected" && sameSubnet(eff.ip, e.ip, eff.mask) && m.networkDiscovery)
      return { ip: e.ip, via: "netbios", dnsServer: null, error: null };
  }
  return fail;
}

// ─── Active Directory domain join ───────────────────────────────────────────
export function domainJoinError(s: LabState, from: MachineKey, domain: string): string | null {
  const d = domain.trim().toLowerCase();
  if (!s.server.isDomainController || s.server.domainName?.toLowerCase() !== d) {
    const r = resolve(s, from, d, { dnsOnly: true });
    if (!r.ip)
      return `An Active Directory Domain Controller (AD DC) for the domain "${domain}" could not be contacted.\n\nEnsure that the domain name is typed correctly.\n\nThe query was for the SRV record for _ldap._tcp.dc._msdcs.${domain}\nThe error was: "DNS name does not exist." (error code 0x0000232B RCODE_NAME_ERROR)`;
    return `The specified domain either does not exist or could not be contacted.`;
  }
  const r = resolve(s, from, d, { dnsOnly: true });
  if (!r.ip)
    return `An Active Directory Domain Controller (AD DC) for the domain "${domain}" could not be contacted.\n\nEnsure that the domain name is typed correctly.\n\nIf the name is correct, click Details for troubleshooting information.\n\nNote: This information is intended for a network administrator. The following error occurred when DNS was queried for the service location (SRV) resource record used to locate an AD DC for domain "${domain}":\n\nThe error was: "This operation returned because the timeout period expired." (error code 0x000005B4 ERROR_TIMEOUT)\n\nThe query was for the SRV record for _ldap._tcp.dc._msdcs.${domain}`;
  const srvIp = effectiveIp(s, "server").ip;
  const eff = effectiveIp(s, from);
  if (!sameSubnet(eff.ip, srvIp, eff.mask) || !sameSubnet(srvIp, eff.ip, effectiveIp(s, "server").mask))
    return `The network path was not found.`;
  return null;
}

// ─── SMB share access & effective permissions ───────────────────────────────
const SHARE_RANK: Record<ShareLevel, number> = { Read: 1, Change: 2, "Full Control": 3 };
const NTFS_RANK: Record<NtfsRight, number> = { Read: 1, "Read & Execute": 1, Write: 2, Modify: 2, "Full Control": 3 };

/** Principals that apply to a user (very small security-group model). OU names act as same-named security groups. */
export function principalsFor(s: LabState, username: string): string[] {
  const nb = s.server.netbiosName ?? "CSS";
  const u = s.server.users.find((x) => x.username.toLowerCase() === username.toLowerCase());
  const list = ["everyone", "authenticated users", `${nb}\\domain users`.toLowerCase(), "domain users", username.toLowerCase(), `${nb}\\${username}`.toLowerCase()];
  if (u) list.push(u.ou.toLowerCase(), `${nb}\\${u.ou}`.toLowerCase());
  for (const g of s.server.groups) {
    if (g.members.map((m) => m.toLowerCase()).includes(username.toLowerCase()))
      list.push(g.name.toLowerCase(), `${nb}\\${g.name}`.toLowerCase());
  }
  if (username.toLowerCase() === "administrator") list.push("administrators", "builtin\\administrators", `${nb}\\domain admins`.toLowerCase());
  return list;
}

export interface ShareAccess {
  ok: boolean;
  level: 0 | 1 | 2 | 3; // 0 none, 1 read, 2 write/modify, 3 full
  error: string | null;
}

export function shareAccess(s: LabState, username: string, shareName: string, needWrite: boolean, from: MachineKey = "client"): ShareAccess {
  const srv = s.machines.server;
  const share = srv.shares.find((x) => x.name.toLowerCase() === shareName.toLowerCase());
  if (!share) return { ok: false, level: 0, error: `\\\\${srv.hostname}\\${shareName}\nWindows cannot access this share. The network name cannot be found.` };
  if (from !== "server") {
    const p = ping({ ...s, machines: { ...s.machines, server: { ...srv, firewall: { ...srv.firewall, icmpEchoIn: true } } } }, from, effectiveIp(s, "server").ip);
    if (!p.ok) return { ok: false, level: 0, error: "Windows cannot access \\\\" + srv.hostname + "\\" + shareName + "\nThe network path was not found. (0x80070035)" };
    if (srv.firewall.enabled && !srv.firewall.fileAndPrinterSharing)
      return { ok: false, level: 0, error: "Windows cannot access \\\\" + srv.hostname + "\\" + shareName + "\nThe network path was not found. (0x80070035)" };
  }
  const pr = principalsFor(s, username);
  const sl = Math.max(0, ...share.sharePerms.filter((p) => pr.includes(p.principal.toLowerCase())).map((p) => SHARE_RANK[p.level]));
  const nl = Math.max(0, ...share.ntfsPerms.filter((p) => pr.includes(p.principal.toLowerCase())).map((p) => NTFS_RANK[p.rights]));
  const level = Math.min(sl, nl) as 0 | 1 | 2 | 3;
  if (level === 0 || (needWrite && level < 2))
    return { ok: false, level, error: `\\\\${srv.hostname}\\${share.name} is not accessible. You might not have permission to use this network resource.\nAccess is denied.` };
  return { ok: true, level, error: null };
}

// ─── Group Policy: folder redirection result for the logged-on user ────────
export interface GpResult {
  applied: string[];
  redirected: { folder: "Desktop" | "Documents"; target: string }[];
  errors: string[];
}

export function computeGroupPolicy(s: LabState, key: MachineKey): GpResult {
  const m = s.machines[key];
  const res: GpResult = { applied: ["Default Domain Policy"], redirected: [], errors: [] };
  if (!m.domain || !s.server.isDomainController) return { applied: ["Local Group Policy"], redirected: [], errors: [] };
  const dc = resolve(s, key, m.domain, { dnsOnly: true });
  if (!dc.ip) {
    res.errors.push("The processing of Group Policy failed because of lack of network connectivity to a domain controller.");
    return res;
  }
  const user = m.loggedInUser.includes("\\") ? m.loggedInUser.split("\\")[1] : null;
  const adUser = user ? s.server.users.find((u) => u.username.toLowerCase() === user.toLowerCase()) : null;
  for (const g of s.server.gpos) {
    if (!g.enabled || !g.linkedTo) continue;
    const linkedToDomain = g.linkedTo.toLowerCase() === s.server.domainName?.toLowerCase();
    const linkedToUserOu = adUser && g.linkedTo.toLowerCase() === adUser.ou.toLowerCase();
    if (!linkedToDomain && !linkedToUserOu) continue;
    res.applied.push(g.name);
    if (!adUser) continue;
    const pairs: ["Desktop" | "Documents", string | null][] = [
      ["Desktop", g.folderRedirection.desktop],
      ["Documents", g.folderRedirection.documents],
    ];
    for (const [folder, path] of pairs) {
      if (!path) continue;
      const mt = path.match(/^\\\\([^\\]+)\\([^\\]+)/);
      if (!mt) {
        res.errors.push(`Folder Redirection failed for ${folder}: invalid target path "${path}".`);
        continue;
      }
      const host = mt[1].toLowerCase();
      const srvHost = s.machines.server.hostname.toLowerCase();
      if (host !== srvHost && host !== `${srvHost}.${s.server.domainName}`.toLowerCase()) {
        res.errors.push(`Folder Redirection failed for ${folder}: the network path ${path} was not found.`);
        continue;
      }
      const acc = shareAccess(s, adUser.username, mt[2], true, key);
      if (!acc.ok) {
        res.errors.push(`Failed to apply policy and redirect folder "${folder}" to "${path.replace("%USERNAME%", adUser.username)}". Error: Access is denied.`);
        continue;
      }
      res.redirected.push({ folder, target: path.replace(/%USERNAME%/gi, adUser.username) });
    }
  }
  return res;
}
