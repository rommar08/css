// Virtual Command Prompt interpreter — reads & mutates the live lab state.
import { useLab } from "@/lib/store/lab";
import { computeGroupPolicy, effectiveIp, isValidIp, isValidMask, ping, resolve, sameSubnet, ROUTER_LAB_GATEWAY } from "@/lib/sim/net";
import type { LabState, MachineKey } from "@/lib/sim/types";

export interface CmdResult {
  lines: string[];
  clear?: boolean;
  exit?: boolean;
}

const SERVICE_ALIASES: Record<string, string> = {
  dhcpserver: "DHCP Server", "dhcp server": "DHCP Server", dns: "DNS Server", "dns server": "DNS Server",
  spooler: "Spooler", "print spooler": "Spooler", netlogon: "Netlogon", termservice: "TermService", lanmanserver: "LanmanServer", dnscache: "Dnscache", dhcp: "Dhcp", ntds: "Active Directory Domain Services",
};

const st = () => useLab.getState();
const pad = (s: string, n = 39) => (s + " ").padEnd(n, ". ").slice(0, n) + ": ";

function adapterBlock(s: LabState, k: MachineKey, all: boolean): string[] {
  const m = s.machines[k];
  const e = effectiveIp(s, k);
  const out = ["", "Ethernet adapter Ethernet0:", ""];
  if (e.state !== "connected") {
    out.push(`   ${pad("Media State", 36)}Media disconnected`, `   ${pad("Connection-specific DNS Suffix", 36)}`);
    if (all) out.push(`   ${pad("Description", 36)}Intel(R) 82574L Gigabit Network Connection`, `   ${pad("Physical Address", 36)}${m.nic.mac}`);
    return out;
  }
  const suffix = m.domain ?? "";
  out.push(`   ${pad("Connection-specific DNS Suffix", 36)}${e.source === "dhcp" ? suffix : ""}`);
  if (all) {
    out.push(`   ${pad("Description", 36)}Intel(R) 82574L Gigabit Network Connection`, `   ${pad("Physical Address", 36)}${m.nic.mac}`, `   ${pad("DHCP Enabled", 36)}${m.nic.dhcp ? "Yes" : "No"}`, `   ${pad("Autoconfiguration Enabled", 36)}Yes`);
  }
  out.push(`   ${pad("Link-local IPv6 Address", 36)}fe80::${k === "server" ? "1c2a:5d1f:9b0e:a101" : "4e7b:22c1:8d3f:b214"}%12`);
  if (e.source === "apipa") out.push(`   ${pad("Autoconfiguration IPv4 Address", 36)}${e.ip}(Preferred)`);
  else out.push(`   ${pad("IPv4 Address", 36)}${e.ip}${all ? "(Preferred)" : ""}`);
  out.push(`   ${pad("Subnet Mask", 36)}${e.mask}`, `   ${pad("Default Gateway", 36)}${e.gateway}`);
  if (all) {
    if (e.source === "dhcp" && m.nic.lease) {
      out.push(`   ${pad("Lease Obtained", 36)}${new Date(m.nic.lease.obtainedAt).toLocaleString()}`, `   ${pad("Lease Expires", 36)}${new Date(m.nic.lease.obtainedAt + 8 * 864e5).toLocaleString()}`, `   ${pad("DHCP Server", 36)}${m.nic.lease.server}`);
    }
    out.push(`   ${pad("DNS Servers", 36)}${e.dns[0] ?? (k === "server" && s.server.roles.DNS ? "127.0.0.1" : "fec0:0:0:ffff::1%1")}`);
    e.dns.slice(1).forEach((d) => out.push(`${" ".repeat(42)}${d}`));
    out.push(`   ${pad("NetBIOS over Tcpip", 36)}Enabled`);
  }
  return out;
}

function ipconfig(k: MachineKey, args: string[]): CmdResult {
  const a = args[0]?.toLowerCase();
  const s = st();
  const m = s.machines[k];
  if (a === "/release") {
    if (!m.nic.dhcp) return { lines: ["", "The operation failed as no adapter is in the state permissible for this operation."] };
    s.releaseLease(k);
    return { lines: ["", "Windows IP Configuration", "", ...adapterBlock(st(), k, false).slice(1)] };
  }
  if (a === "/renew") {
    if (!m.nic.dhcp) return { lines: ["", "The operation failed as no adapter is in the state permissible for this operation."] };
    if (effectiveIp(s, k).state !== "connected") return { lines: ["", "No operation can be performed on Ethernet0 while it has its media disconnected."] };
    const ok = s.renewLease(k);
    if (!ok) return { lines: ["", "Windows IP Configuration", "", "An error occurred while renewing interface Ethernet0 : unable to contact your DHCP server. Request has timed out."] };
    return { lines: ["", "Windows IP Configuration", ...adapterBlock(st(), k, false)] };
  }
  if (a === "/flushdns") {
    s.update((d) => { d.machines[k].dnsCache = []; });
    return { lines: ["", "Windows IP Configuration", "", "Successfully flushed the DNS Resolver Cache."] };
  }
  if (a === "/displaydns") {
    const c = m.dnsCache;
    return { lines: ["", "Windows IP Configuration", "", ...(c.length ? c.flatMap((x) => [`    ${x.name}`, "    ----------------------------------------", `    Record Name . . . . . : ${x.name}`, "    Record Type . . . . . : 1", `    A (Host) Record . . . : ${x.ip}`, ""]) : ["Could not display the DNS Resolver Cache."])] };
  }
  const all = a === "/all";
  if (a && !all) return { lines: ["", `Error: unrecognized or incomplete command line.`, "", "USAGE:", "    ipconfig [/all | /release | /renew | /flushdns | /displaydns]"] };
  const head = ["", "Windows IP Configuration", ""];
  if (all) head.push(`   ${pad("Host Name", 36)}${m.hostname}`, `   ${pad("Primary Dns Suffix", 36)}${m.domain ?? ""}`, `   ${pad("Node Type", 36)}Hybrid`, `   ${pad("IP Routing Enabled", 36)}No`, `   ${pad("WINS Proxy Enabled", 36)}No`);
  return { lines: [...head, ...adapterBlock(s, k, all)] };
}

function doPing(k: MachineKey, args: string[]): CmdResult {
  const target = args.find((x) => !x.startsWith("-") && !/^\d+$/.test(x)) ?? args[0];
  if (!target) return { lines: ["", "Usage: ping [-t] [-n count] target_name"] };
  const s = st();
  const r = resolve(s, k, target);
  if (!r.ip) return { lines: [`Ping request could not find host ${target}. Please check the name and try again.`] };
  if (r.via === "dns") s.update((d) => { if (!d.machines[k].dnsCache.some((c) => c.name === target.toLowerCase())) d.machines[k].dnsCache.push({ name: target.toLowerCase(), ip: r.ip! }); });
  const nIdx = args.indexOf("-n");
  const n = Math.min(nIdx >= 0 ? Number(args[nIdx + 1]) || 4 : args.includes("-t") ? 8 : 4, 20);
  const res = ping(s, k, r.ip);
  const label = r.via === "literal" ? r.ip : `${target} [${r.ip}]`;
  const lines = ["", `Pinging ${label} with 32 bytes of data:`];
  let ok = 0;
  for (let i = 0; i < n; i++) {
    if (res.ok) { ok++; lines.push(`Reply from ${r.ip}: bytes=32 time${r.ip === effectiveIp(s, k).ip ? "<1" : "=" + (1 + (i % 2))}ms TTL=128`); }
    else if (res.reason === "unreachable") lines.push(`Reply from ${res.replyFrom ?? effectiveIp(s, k).ip}: Destination host unreachable.`);
    else if (res.reason === "general-failure") lines.push("General failure.");
    else lines.push("Request timed out.");
  }
  const rec = res.reason === "unreachable" ? n : ok;
  lines.push("", `Ping statistics for ${r.ip}:`, `    Packets: Sent = ${n}, Received = ${rec}, Lost = ${n - rec} (${Math.round(((n - rec) / n) * 100)}% loss),`);
  if (ok) lines.push("Approximate round trip times in milli-seconds:", "    Minimum = 1ms, Maximum = 2ms, Average = 1ms");
  if (args.includes("-t")) lines.push("Control-C", "^C");
  return { lines };
}

function tracert(k: MachineKey, args: string[]): CmdResult {
  const t = args[0];
  if (!t) return { lines: ["", "Usage: tracert target_name"] };
  const s = st();
  const r = resolve(s, k, t);
  if (!r.ip) return { lines: [`Unable to resolve target system name ${t}.`] };
  const e = effectiveIp(s, k);
  const lines = ["", `Tracing route to ${r.via === "literal" ? r.ip : `${t} [${r.ip}]`}`, "over a maximum of 30 hops:", ""];
  const p = ping(s, k, r.ip);
  if (p.ok) lines.push(`  1    <1 ms    <1 ms    <1 ms  ${r.ip}`);
  else if (e.gateway === ROUTER_LAB_GATEWAY && s.topology.switchToRouter && !sameSubnet(e.ip, r.ip, e.mask)) {
    lines.push(`  1     1 ms    <1 ms    <1 ms  ${ROUTER_LAB_GATEWAY}`);
    for (let i = 2; i <= 4; i++) lines.push(`  ${i}     *        *        *     Request timed out.`);
  } else for (let i = 1; i <= 4; i++) lines.push(`  ${i}     *        *        *     Request timed out.`);
  lines.push("", "Trace complete.");
  return { lines };
}

function nslookup(k: MachineKey, args: string[]): CmdResult {
  const s = st();
  const e = effectiveIp(s, k);
  const dns = e.dns[0] ?? (k === "server" && s.server.roles.DNS ? "127.0.0.1" : "");
  const srvName = dns && (dns === effectiveIp(s, "server").ip || dns === "127.0.0.1") && s.server.roles.DNS ? (s.server.domainName ? `${s.machines.server.hostname.toLowerCase()}.${s.server.domainName}` : "UnKnown") : "UnKnown";
  if (!dns) return { lines: ["*** Default servers are not available", "Server:  UnKnown", "Address:  127.0.0.1", ""] };
  const head = [`Server:  ${srvName}`, `Address:  ${dns}`, ""];
  const name = args[0];
  if (!name) return { lines: [...head, "> (interactive mode not supported — use: nslookup <name>)"] };
  const r = k === "server" && dns === "127.0.0.1" ? resolve({ ...s, machines: { ...s.machines, server: { ...s.machines.server, nic: { ...s.machines.server.nic, dns1: effectiveIp(s, "server").ip, dnsAuto: false } } } }, k, name, { dnsOnly: true }) : resolve(s, k, name, { dnsOnly: true });
  if (r.ip) return { lines: [...head, `Name:    ${name}`, `Address:  ${r.ip}`, ""] };
  if (r.error === "nxdomain") return { lines: [...head, `*** ${srvName} can't find ${name}: Non-existent domain`] };
  return { lines: ["DNS request timed out.", "    timeout was 2 seconds.", ...head, "DNS request timed out.", "    timeout was 2 seconds.", `*** Request to ${srvName} timed-out`] };
}

function netsh(k: MachineKey, raw: string): CmdResult {
  const s = st();
  const low = raw.toLowerCase();
  if (/interface (ip|ipv4) show config/.test(low)) {
    const m = s.machines[k];
    const e = effectiveIp(s, k);
    return { lines: ["", 'Configuration for interface "Ethernet0"', `    DHCP enabled:                         ${m.nic.dhcp ? "Yes" : "No"}`, `    IP Address:                           ${e.ip}`, `    Subnet Prefix:                        ${e.mask}`, `    Default Gateway:                      ${e.gateway}`, `    ${m.nic.dnsAuto && m.nic.dhcp ? "DNS servers configured through DHCP" : "Statically Configured DNS Servers"}:  ${e.dns.join(", ") || "None"}`, ""] };
  }
  let mt = low.match(/interface (?:ip|ipv4) set address (?:name=)?"?ethernet0"? (?:source=)?static (?:address=)?(\S+) (?:mask=)?(\S+)(?: (?:gateway=)?(\S+))?/);
  if (mt) {
    const [, ip, mask, gw] = mt;
    if (!isValidIp(ip) || !isValidMask(mask) || (gw && !isValidIp(gw))) return { lines: ["The parameter is incorrect.", ""] };
    s.update((d) => { const n = d.machines[k].nic; n.dhcp = false; n.ip = ip; n.mask = mask; n.gateway = gw ?? ""; n.lease = null; if (n.dnsAuto) n.dnsAuto = false; });
    return { lines: [""] };
  }
  if (/interface (ip|ipv4) set address (name=)?"?ethernet0"? (source=)?dhcp/.test(low)) {
    s.update((d) => { d.machines[k].nic.dhcp = true; });
    s.renewLease(k);
    return { lines: [""] };
  }
  mt = low.match(/interface (?:ip|ipv4) set dns(?:servers)? (?:name=)?"?ethernet0"? (?:source=)?static (?:address=)?(\S+)/);
  if (mt) {
    if (!isValidIp(mt[1])) return { lines: ["The parameter is incorrect.", ""] };
    s.update((d) => { const n = d.machines[k].nic; n.dnsAuto = false; n.dns1 = mt![1]; });
    return { lines: [""] };
  }
  if (/advfirewall set allprofiles state (on|off)/.test(low)) {
    const on = low.endsWith("on");
    s.update((d) => { d.machines[k].firewall.enabled = on; });
    return { lines: ["Ok.", ""] };
  }
  if (/advfirewall firewall set rule/.test(low) && /enable=(yes|no)/.test(low)) {
    const en = /enable=yes/.test(low);
    const grp = /echo request|icmp/.test(low) ? "icmpEchoIn" : /file and printer sharing|smb/.test(low) ? "fileAndPrinterSharing" : /remote desktop/.test(low) ? "remoteDesktop" : null;
    if (!grp) return { lines: ["No rules match the specified criteria.", ""] };
    s.update((d) => { (d.machines[k].firewall as unknown as Record<string, boolean>)[grp] = en; });
    return { lines: ["", "Updated 2 rule(s).", "Ok.", ""] };
  }
  if (/advfirewall show allprofiles/.test(low)) return { lines: ["", "Domain Profile Settings:", "----------------------------------------------------------------------", `State                                 ${s.machines[k].firewall.enabled ? "ON" : "OFF"}`, "", "Ok."] };
  return { lines: ["", "The following command was not found: " + raw.replace(/^netsh\s*/i, ""), "", "Supported: interface ip show config | interface ip set address \"Ethernet0\" static <ip> <mask> <gw> | ... dhcp", "           interface ip set dns \"Ethernet0\" static <ip> | advfirewall set allprofiles state on|off", '           advfirewall firewall set rule name="File and Printer Sharing (Echo Request - ICMPv4-In)" new enable=yes'] };
}

function gpupdate(k: MachineKey): CmdResult {
  const s = st();
  const m = s.machines[k];
  const lines = ["Updating policy...", ""];
  if (!m.domain) {
    s.update((d) => { d.machines[k].gpLastApplied = Date.now(); });
    return { lines: [...lines, "Computer Policy update has completed successfully.", "User Policy update has completed successfully.", ""] };
  }
  const r = computeGroupPolicy(s, k);
  s.update((d) => {
    d.machines[k].gpLastApplied = Date.now();
    if (k === "client" && m.loggedInUser.includes("\\")) d.machines[k].redirectedFolders = r.redirected;
  });
  if (r.errors.some((e) => e.includes("connectivity"))) return { lines: [...lines, "Computer policy could not be updated successfully. The following errors were encountered:", "", r.errors[0], "", "User Policy could not be updated successfully."] };
  lines.push("Computer Policy update has completed successfully.");
  if (r.errors.length) lines.push("", "User Policy update has completed successfully.", "", "The following warnings were encountered during user policy processing:", "", ...r.errors, "", "For more detailed information, review the event log or run GPRESULT /H GPReport.html from the command line.");
  else lines.push("User Policy update has completed successfully.");
  if (r.redirected.length) lines.push("", "Certain user policies are enabled that can only run during logon. (Folder Redirection applied)");
  return { lines: [...lines, ""] };
}

function netCmd(k: MachineKey, args: string[]): CmdResult {
  const s = st();
  const sub = args[0]?.toLowerCase();
  const isDc = k === "server" && s.server.isDomainController;
  if (sub === "user") {
    if (args.length === 1) {
      const users = isDc ? ["Administrator", "Guest", "krbtgt", ...s.server.users.map((u) => u.username)] : ["Administrator", "DefaultAccount", "Guest", "Trainee", "WDAGUtilityAccount"];
      const rows: string[] = [];
      for (let i = 0; i < users.length; i += 3) rows.push(users.slice(i, i + 3).map((u) => u.padEnd(25)).join(""));
      return { lines: ["", `User accounts for \\\\${s.machines[k].hostname}`, "", "-------------------------------------------------------------------------------", ...rows, "The command completed successfully.", ""] };
    }
    const name = args[1];
    if (args.some((a) => a.toLowerCase() === "/add")) {
      if (!isDc) return { lines: ["System error 5 has occurred.", "", "Access is denied.", ""] };
      const pw = args[2] ?? "";
      const pol = s.server.passwordPolicy;
      if (pw.length < pol.minLength || (pol.complexity && !(/[A-Z]/.test(pw) && /[a-z]/.test(pw) && /\d/.test(pw)))) return { lines: ["The password does not meet the password policy requirements. Check the minimum password length, password complexity and password history requirements.", "", "More help is available by typing NET HELPMSG 2245.", ""] };
      s.update((d) => { d.server.users.push({ username: name, firstName: name, lastName: "", ou: "Users", password: pw, mustChangePassword: false, passwordNeverExpires: false, enabled: true }); });
      return { lines: ["The command completed successfully.", ""] };
    }
    const u = s.server.users.find((x) => x.username.toLowerCase() === name.toLowerCase());
    if (!u && name.toLowerCase() !== "administrator") return { lines: ["The user name could not be found.", "", "More help is available by typing NET HELPMSG 2221.", ""] };
    return { lines: ["", `User name                    ${u?.username ?? "Administrator"}`, `Full Name                    ${u ? `${u.firstName} ${u.lastName}` : ""}`, `Account active               ${u ? (u.enabled ? "Yes" : "No") : "Yes"}`, `Password expires             ${u?.passwordNeverExpires ? "Never" : "42 days"}`, `User must change password    ${u?.mustChangePassword ? "Yes" : "No"}`, "", "The command completed successfully.", ""] };
  }
  if (sub === "share") {
    const sh = s.machines[k].shares;
    return { lines: ["", "Share name   Resource                        Remark", "-------------------------------------------------------------------------------", "C$           C:\\                             Default share", "IPC$                                         Remote IPC", "ADMIN$       C:\\Windows                      Remote Admin", ...(isDc ? ["NETLOGON     C:\\Windows\\SYSVOL\\sysvol\\" + s.server.domainName + "\\SCRIPTS", "SYSVOL       C:\\Windows\\SYSVOL\\sysvol"] : []), ...sh.map((x) => `${x.name.padEnd(13)}${x.path}`), "The command completed successfully.", ""] };
  }
  if (sub === "start" || sub === "stop") {
    const raw = args.slice(1).join(" ").replace(/"/g, "").toLowerCase();
    if (!raw) return { lines: ["", "These Windows services are started:", "", ...Object.entries(s.machines[k].services).filter(([, v]) => v === "Running").map(([n]) => "   " + n), "", "The command completed successfully."] };
    const svc = SERVICE_ALIASES[raw] ?? Object.keys(s.machines[k].services).find((x) => x.toLowerCase() === raw);
    if (!svc || !(svc in s.machines[k].services)) return { lines: ["The service name is invalid.", "", "More help is available by typing NET HELPMSG 2185.", ""] };
    if (svc === "DHCP Server" && !s.server.roles.DHCP) return { lines: ["The service name is invalid.", ""] };
    if (svc === "DNS Server" && !s.server.roles.DNS) return { lines: ["The service name is invalid.", ""] };
    const cur = s.machines[k].services[svc];
    if (sub === "start" && cur === "Running") return { lines: ["The requested service has already been started.", ""] };
    if (sub === "stop" && cur === "Stopped") return { lines: [`The ${svc} service is not started.`, ""] };
    s.update((d) => { d.machines[k].services[svc] = sub === "start" ? "Running" : "Stopped"; });
    return { lines: [`The ${svc} service is ${sub === "start" ? "starting" : "stopping"}.`, `The ${svc} service was ${sub === "start" ? "started" : "stopped"} successfully.`, ""] };
  }
  if (sub === "use") {
    const p = args[1];
    if (!p) return { lines: ["New connections will be remembered.", "", "There are no entries in the list.", ""] };
    return { lines: ["Use File Explorer to map network drives in this simulator.", ""] };
  }
  return { lines: ["The syntax of this command is:", "", "NET", "    [ SHARE | START | STOP | USER | USE ]", ""] };
}

function systeminfo(k: MachineKey): CmdResult {
  const s = st();
  const m = s.machines[k];
  const e = effectiveIp(s, k);
  return { lines: ["", `Host Name:                 ${m.hostname}`, `OS Name:                   Microsoft ${m.os}`, `OS Version:                10.0.${k === "server" ? "20348" : "22631"} N/A Build ${k === "server" ? "20348" : "22631"}`, `OS Configuration:          ${k === "server" ? (s.server.isDomainController ? "Primary Domain Controller" : "Standalone Server") : m.domain ? "Member Workstation" : "Standalone Workstation"}`, "System Manufacturer:       CSS-Lab Virtual Platform", "Processor(s):              1 Processor(s) Installed.", "Total Physical Memory:     8,192 MB", `Domain:                    ${m.domain ?? "WORKGROUP"}`, `Logon Server:              \\\\${m.domain ? s.machines.server.hostname : m.hostname}`, `Network Card(s):           1 NIC(s) Installed.`, "                           [01]: Intel(R) 82574L Gigabit Network Connection", "                                 Connection Name: Ethernet0", `                                 DHCP Enabled:    ${m.nic.dhcp ? "Yes" : "No"}`, "                                 IP address(es)", `                                 [01]: ${e.ip || "N/A"}`, ""] };
}

const HELP = ["For more information on a specific command, type the command followed by /?", "", "CLS            Clears the screen.", "EXIT           Quits the CMD.EXE program.", "GPRESULT       Displays Group Policy information.", "GPUPDATE       Refreshes Group Policy settings (gpupdate /force).", "HOSTNAME       Prints the computer name.", "IPCONFIG       /all /release /renew /flushdns /displaydns", "NET            user | share | start | stop | use", "NETSH          Network shell: interface ip / advfirewall", "NSLOOKUP       Queries DNS: nslookup <name>", "PING           ping [-t] [-n count] <target>", "SC             sc query <service>", "SHUTDOWN       shutdown /r /t 0 restarts the computer.", "SYSTEMINFO     Displays machine configuration.", "TRACERT        Traces route to a host.", "VER            Displays the Windows version.", "WHOAMI         Displays the logged-on user.", ""];

export function promptFor(k: MachineKey): string {
  const m = st().machines[k];
  const u = m.loggedInUser.includes("\\") ? m.loggedInUser.split("\\")[1] : m.loggedInUser;
  return `C:\\Users\\${u}>`;
}

export function runCommand(input: string, k: MachineKey): CmdResult {
  const raw = input.trim();
  if (!raw) return { lines: [] };
  const parts = raw.match(/"[^"]*"|\S+/g)?.map((p) => p.replace(/^"|"$/g, "")) ?? [];
  const cmd = parts[0].toLowerCase().replace(/\.exe$/, "");
  const args = parts.slice(1);
  const s = st();
  const m = s.machines[k];
  switch (cmd) {
    case "cls": return { lines: [], clear: true };
    case "help": return { lines: HELP };
    case "exit": return { lines: [], exit: true };
    case "hostname": return { lines: [m.hostname] };
    case "whoami": return { lines: [(m.loggedInUser.includes("\\") ? m.loggedInUser : `${m.hostname}\\${m.loggedInUser}`).toLowerCase()] };
    case "ver": return { lines: ["", `Microsoft Windows [Version 10.0.${k === "server" ? "20348.2113" : "22631.2861"}]`] };
    case "ipconfig": return ipconfig(k, args);
    case "ping": return doPing(k, args);
    case "tracert": return tracert(k, args);
    case "nslookup": return nslookup(k, args);
    case "netsh": return netsh(k, raw);
    case "gpupdate": return gpupdate(k);
    case "gpresult": {
      const r = computeGroupPolicy(s, k);
      return { lines: ["", "RSOP data for " + m.loggedInUser + " on " + m.hostname, "", `    Domain Name:     ${m.domain ?? "N/A"}`, `    Last time Group Policy was applied: ${m.gpLastApplied ? new Date(m.gpLastApplied).toLocaleString() : "N/A"}`, "", "    Applied Group Policy Objects", "    -----------------------------", ...r.applied.map((a) => "        " + a), "", ...(r.redirected.length ? ["    Folder Redirection", ...r.redirected.map((x) => `        ${x.folder} -> ${x.target}`)] : []), ""] };
    }
    case "net": return netCmd(k, args);
    case "sc": {
      const name = SERVICE_ALIASES[(args[1] ?? "").toLowerCase()] ?? args[1];
      const v = name ? m.services[name] : undefined;
      if (!v) return { lines: ["[SC] EnumQueryServicesStatus:OpenService FAILED 1060:", "", "The specified service does not exist as an installed service.", ""] };
      return { lines: ["", `SERVICE_NAME: ${name}`, "        TYPE               : 20  WIN32_SHARE_PROCESS", `        STATE              : ${v === "Running" ? "4  RUNNING" : "1  STOPPED"}`, ""] };
    }
    case "systeminfo": return systeminfo(k);
    case "shutdown":
      if (args.some((a) => a.toLowerCase() === "/r")) { setTimeout(() => st().reboot(k), 600); return { lines: ["Restarting the computer…"] }; }
      return { lines: ["Usage: shutdown /r /t 0"] };
    default:
      return { lines: [`'${parts[0]}' is not recognized as an internal or external command,`, "operable program or batch file."] };
  }
}
