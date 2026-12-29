import type { LabState } from "@/lib/sim/types";
import type { Coc3Target } from "@/lib/content/defaults";
import { effectiveIp, shareAccess } from "@/lib/sim/net";

export interface StepEval {
  passed: boolean;
  detail: string;
}

export function evaluateCoc3(s: LabState, t: Coc3Target): Record<string, StepEval> {
  const srv = s.machines.server;
  const cli = s.machines.client;
  const srvEff = effectiveIp(s, "server");
  const cliEff = effectiveIp(s, "client");

  const renameOk = srv.hostname.toUpperCase() === t.serverHostname.toUpperCase() && !srv.pendingReboot;
  const ipOk = !srv.nic.dhcp && srv.nic.ip === t.serverIp && srv.nic.mask === t.serverMask;
  const fwOk = srv.firewall.icmpEchoIn && srv.firewall.fileAndPrinterSharing;
  const rdpOk = srv.rdpEnabled && srv.firewall.remoteDesktop;
  const rolesOk = s.server.roles.ADDS && s.server.roles.DNS && s.server.roles.DHCP && s.server.roles.PRINT && s.server.roles.FILE;
  const dcOk = s.server.isDomainController && s.server.domainName?.toLowerCase() === t.domain.toLowerCase();
  const missingOus = t.ous.filter((o) => !s.server.ous.some((x) => x.toLowerCase() === o.toLowerCase()));
  const ouOk = dcOk && missingOus.length === 0;
  const missingUsers = t.users.filter((u) => !s.server.users.some((x) => x.username.toLowerCase() === u.username.toLowerCase() && x.ou.toLowerCase() === u.ou.toLowerCase() && x.enabled));
  const usersOk = dcOk && missingUsers.length === 0;

  const sc = s.server.dhcp.scopes.find((x) => x.start === t.scope.start && x.end === t.scope.end && x.mask === t.scope.mask);
  const exOk = !t.scope.exclusionStart || !!sc?.exclusions.some((e) => e.start === t.scope.exclusionStart && e.end === t.scope.exclusionEnd);
  const scopeOk = !!sc && sc.active && (!s.server.isDomainController || s.server.dhcp.authorized) && exOk && srv.services["DHCP Server"] === "Running";

  const testUser = t.users[0]?.username ?? "jdelacruz";
  const shareOk = srv.shares.some((x) => x.name.toLowerCase() === t.shareName.toLowerCase()) && shareAccess(s, testUser, t.shareName, true, "server").ok;

  const gpo = s.server.gpos.find((g) => g.enabled && g.linkedTo?.toLowerCase() === t.redirectOu.toLowerCase() && g.folderRedirection.desktop && g.folderRedirection.documents);
  const gpoOk = !!gpo && gpo.folderRedirection.desktop!.toLowerCase().includes(t.shareName.toLowerCase()) && gpo.folderRedirection.documents!.toLowerCase().includes(t.shareName.toLowerCase());

  const gpUpdateOk = srv.gpLastApplied !== null || cli.gpLastApplied !== null;
  const cliDnsOk = cliEff.dns.includes(t.serverIp);
  const cliJoinOk = cli.domain?.toLowerCase() === t.domain.toLowerCase() && !cli.pendingReboot;
  const cliLoginOk = cliJoinOk && cli.loggedInUser.includes("\\") && s.server.users.some((u) => cli.loggedInUser.toLowerCase().endsWith("\\" + u.username.toLowerCase()));
  const redirOk = cliLoginOk && cli.redirectedFolders.some((f) => f.folder === "Desktop") && cli.redirectedFolders.some((f) => f.folder === "Documents");

  return {
    "coc3.pre.rename": { passed: renameOk, detail: renameOk ? `Hostname is ${srv.hostname}` : `Current: ${srv.hostname}${srv.pendingHostname ? ` (pending restart → ${srv.pendingHostname})` : ""}, target: ${t.serverHostname}` },
    "coc3.pre.ip": { passed: ipOk, detail: ipOk ? `Static ${srvEff.ip}/${srvEff.mask}` : `Expected static ${t.serverIp} / ${t.serverMask}` },
    "coc3.pre.firewall": { passed: fwOk, detail: fwOk ? "ICMPv4 Echo & SMB allowed" : "Enable ICMPv4-In & File/Printer Sharing in Firewall" },
    "coc3.pre.rdp": { passed: rdpOk, detail: rdpOk ? "Remote Desktop enabled" : "Enable Remote Desktop in System Properties" },
    "coc3.roles.install": { passed: rolesOk, detail: rolesOk ? "AD DS, DNS, DHCP, Print, File installed" : "Install all 5 roles in Server Manager" },
    "coc3.ad.promote": { passed: dcOk, detail: dcOk ? `Domain Controller for ${s.server.domainName}` : `Promote to DC (${t.domain})` },
    "coc3.ad.ou": { passed: ouOk, detail: ouOk ? `OUs created: ${t.ous.join(", ")}` : `Missing OUs: ${missingOus.join(", ")}` },
    "coc3.ad.users": { passed: usersOk, detail: usersOk ? "Required domain users active" : `Missing/wrong OU: ${missingUsers.map((u) => `${u.username}→${u.ou}`).join(", ")}` },
    "coc3.dhcp.scope": { passed: scopeOk, detail: scopeOk ? `Scope ${sc?.name} active & authorized` : `Need active & authorized scope ${t.scope.start}–${t.scope.end} excl ${t.scope.exclusionStart}–${t.scope.exclusionEnd}` },
    "coc3.gpo.share": { passed: shareOk, detail: shareOk ? `\\\\${srv.hostname}\\${t.shareName} writable by ${testUser}` : `Create share ${t.shareName} with Change + NTFS Modify permissions` },
    "coc3.gpo.redirect": { passed: gpoOk, detail: gpoOk ? `GPO "${gpo?.name}" linked to ${t.redirectOu}` : `Link GPO to ${t.redirectOu} redirecting Desktop & Documents to \\\\${t.serverHostname}\\${t.shareName}` },
    "coc3.gpo.update": { passed: gpUpdateOk, detail: gpUpdateOk ? "gpupdate /force executed" : "Run gpupdate /force in Command Prompt" },
    "coc3.client.dns": { passed: cliDnsOk, detail: cliDnsOk ? `Client DNS → ${t.serverIp}` : `Point PC-CLIENT01 Preferred DNS (or DHCP DNS) to ${t.serverIp}` },
    "coc3.client.join": { passed: cliJoinOk, detail: cliJoinOk ? `Joined ${cli.domain}` : `Join client to ${t.domain} and restart` },
    "coc3.client.login": { passed: cliLoginOk, detail: cliLoginOk ? `Signed in as ${cli.loggedInUser}` : "Click Switch User on client and sign in with a created Domain User" },
    "coc3.client.verify": { passed: redirOk, detail: redirOk ? "Desktop & Documents redirected to server share" : "Sign in as user in target OU & run gpupdate /force so folders redirect" },
  };
}
