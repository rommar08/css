// COC 4 Fault-Injection Engine: Working baseline builder + 10 real-life NC II exam fault injectors & live fix verifiers.
import { assembledHardware, installedDisk } from "@/lib/sim/initial";
import { simulateBoot } from "@/lib/sim/boot";
import { computeGroupPolicy, domainJoinError, effectiveIp, ping, requestLease, resolve, shareAccess } from "@/lib/sim/net";
import type { LabState, WireColor } from "@/lib/sim/types";
import type { Coc3Target } from "@/lib/content/defaults";

const T568B: WireColor[] = ["white-orange", "orange", "white-green", "blue", "white-blue", "green", "white-brown", "brown"];

/** Establishes a working hardware rig + AD Domain network so individual faults isolate a realistic break. */
export function buildWorkingBaseline(d: LabState, t: Coc3Target) {
  d.hardware = assembledHardware();
  d.bios = { sataMode: "AHCI", bootMode: "UEFI", secureBoot: true, bootOrder: ["SSD", "USB", "DVD", "Network"], date: "2026-12-29", dateCorrect: true, saved: true };
  d.usb = { created: true, iso: "Win11_23H2_English_x64.iso", scheme: "GPT", target: "UEFI (non CSM)", fileSystem: "NTFS" };
  d.disk = installedDisk("Windows 11 Pro");
  d.cable = { endA: [...T568B], endB: [...T568B], crimpedA: true, crimpedB: true, openPins: [], lastTest: Array(8).fill("ok") };
  d.topology = { serverToSwitch: true, clientToSwitch: true, switchToRouter: true, switchPowered: true };

  // Server SRV-DC01
  const srv = d.machines.server;
  srv.hostname = t.serverHostname;
  srv.pendingHostname = null;
  srv.pendingReboot = false;
  srv.powered = true;
  srv.domain = t.domain;
  srv.workgroup = "";
  srv.loggedInUser = `${t.netbios}\\Administrator`;
  srv.networkProfile = "Domain";
  srv.networkDiscovery = true;
  srv.fileAndPrinterSharing = true;
  srv.rdpEnabled = true;
  srv.firewall = { enabled: true, icmpEchoIn: true, fileAndPrinterSharing: true, remoteDesktop: true };
  srv.drivers = { chipset: "ok", display: "ok", network: "ok", audio: "ok" };
  srv.nic = { ...srv.nic, cableConnected: true, enabled: true, dhcp: false, ip: t.serverIp, mask: t.serverMask, gateway: t.serverGateway, dnsAuto: false, dns1: "127.0.0.1", dns2: "", lease: null };
  srv.services = { Spooler: "Running", LanmanServer: "Running", Netlogon: "Running", "DNS Server": "Running", "DHCP Server": "Running", "Active Directory Domain Services": "Running", TermService: "Running" };

  d.server.roles = { ADDS: true, DNS: true, DHCP: true, PRINT: true, FILE: true };
  d.server.isDomainController = true;
  d.server.domainName = t.domain;
  d.server.netbiosName = t.netbios;
  d.server.ous = [...t.ous];
  d.server.users = t.users.map((u) => ({ ...u, password: "User@123", mustChangePassword: false, passwordNeverExpires: true, enabled: true }));
  d.server.groups = [{ name: "Domain Users", members: t.users.map((u) => u.username) }, { name: "Domain Admins", members: ["Administrator"] }, ...t.ous.map((o) => ({ name: o, members: t.users.filter((u) => u.ou === o).map((u) => u.username) }))];
  d.server.dhcp = {
    authorized: true,
    scopes: [{
      name: t.scope.name, start: t.scope.start, end: t.scope.end, mask: t.scope.mask,
      router: t.scope.router, dns: t.serverIp, domainName: t.domain,
      exclusions: t.scope.exclusionStart ? [{ start: t.scope.exclusionStart, end: t.scope.exclusionEnd }] : [],
      active: true, leaseDays: 8,
    }],
  };
  d.server.dnsZones = [{
    name: t.domain,
    records: [
      { name: "@", type: "SOA", value: `${t.serverHostname.toLowerCase()}.${t.domain}` },
      { name: "@", type: "A", value: t.serverIp },
      { name: t.serverHostname.toLowerCase(), type: "A", value: t.serverIp },
    ],
  }];
  srv.shares = [{
    name: t.shareName,
    path: t.sharePath,
    sharePerms: [{ principal: "Administrators", level: "Full Control" }, { principal: `${t.netbios}\\Domain Users`, level: "Change" }],
    ntfsPerms: [{ principal: "Administrators", rights: "Full Control" }, { principal: `${t.netbios}\\Domain Users`, rights: "Modify" }],
  }];
  d.server.gpos = [{
    name: t.redirectGpo,
    linkedTo: t.redirectOu,
    enabled: true,
    folderRedirection: {
      desktop: `\\\\${t.serverHostname}\\${t.shareName}\\%USERNAME%`,
      documents: `\\\\${t.serverHostname}\\${t.shareName}\\%USERNAME%`,
    },
  }];

  // Client PC-CLIENT01
  const cli = d.machines.client;
  const u0 = t.users[0]?.username ?? "jdelacruz";
  cli.hostname = t.clientHostname;
  cli.pendingHostname = null;
  cli.pendingReboot = false;
  cli.powered = true;
  cli.domain = t.domain;
  cli.workgroup = "";
  cli.loggedInUser = `${t.netbios}\\${u0}`;
  cli.networkProfile = "Domain";
  cli.networkDiscovery = true;
  cli.fileAndPrinterSharing = true;
  cli.firewall = { enabled: true, icmpEchoIn: true, fileAndPrinterSharing: true, remoteDesktop: false };
  cli.drivers = { chipset: "ok", display: "ok", network: "ok", audio: "ok" };
  cli.nic = { ...cli.nic, cableConnected: true, enabled: true, dhcp: true, ip: "", mask: "", gateway: "", dnsAuto: true, dns1: "", dns2: "", lease: null };
  cli.nic.lease = requestLease(d, "client");
  cli.dnsCache = [];
  cli.redirectedFolders = computeGroupPolicy(d, "client").redirected;
}

export type FaultWorkspace = "bench" | "cable" | "vm";

export function workspaceForFault(key: string, area?: string): FaultWorkspace {
  if (key === "fault.lan_tester" || area === "cabling") return "cable";
  if (["fault.no_display", "fault.no_post", "fault.cmos", "fault.no_boot"].includes(key) || area === "hardware" || area === "boot") return "bench";
  return "vm";
}

export function injectFault(d: LabState, key: string, t: Coc3Target) {
  buildWorkingBaseline(d, t);
  d.activeFaults = [key];
  switch (key) {
    case "fault.no_display":
      d.hardware.ramSeated = [false, false, false, false];
      d.hardware.dimmDusty = true;
      break;
    case "fault.no_post":
      d.hardware.cpu8pin = false;
      d.hardware.thermalPaste = false;
      break;
    case "fault.cmos":
      d.hardware.cmosVoltage = 1.8;
      d.bios.saved = false;
      d.bios.date = "2009-01-01";
      d.bios.dateCorrect = false;
      d.bios.bootOrder = ["Network", "DVD", "USB", "SSD"];
      break;
    case "fault.no_boot":
      d.hardware.sataData = false;
      d.bios.bootOrder = ["Network", "DVD", "USB", "SSD"];
      break;
    case "fault.driver":
      d.machines.client.drivers.audio = "missing";
      d.machines.client.drivers.network = "corrupted";
      break;
    case "fault.lan_tester":
      // Swapped pin 4 & 6 -> 1-2-3-6-5-4-7-8
      d.cable.endB = ["white-orange", "orange", "white-green", "green", "white-blue", "blue", "white-brown", "brown"];
      d.cable.lastTest = null;
      break;
    case "fault.apipa":
      d.machines.server.services["DHCP Server"] = "Stopped";
      if (d.server.dhcp.scopes[0]) d.server.dhcp.scopes[0].active = false;
      d.machines.client.nic.lease = null;
      break;
    case "fault.dns":
      d.machines.client.nic.dnsAuto = false;
      d.machines.client.nic.dns1 = "8.8.8.8";
      d.machines.client.dnsCache = [{ name: t.domain, ip: "203.0.113.99" }];
      break;
    case "fault.rto":
      d.machines.server.firewall.icmpEchoIn = false;
      d.machines.client.firewall.icmpEchoIn = false;
      break;
    case "fault.access_denied":
      if (d.machines.server.shares[0]) {
        d.machines.server.shares[0].sharePerms = [{ principal: "Administrators", level: "Full Control" }];
        d.machines.server.shares[0].ntfsPerms = [{ principal: "Administrators", rights: "Full Control" }];
      }
      d.machines.client.redirectedFolders = [];
      break;
    default:
      // Custom admin-added fault: default to stopping DHCP or unseating RAM based on key
      d.machines.server.services["DHCP Server"] = "Stopped";
      d.machines.client.nic.lease = null;
  }
}

export function verifyFaultFixed(s: LabState, key: string, t: Coc3Target): { fixed: boolean; reason: string } {
  const boot = simulateBoot(s.hardware, s.bios, s.usb, s.disk);
  switch (key) {
    case "fault.no_display":
      return { fixed: boot.stage !== "no-display-beep" && !s.hardware.dimmDusty && s.hardware.ram.some((r, i) => r && s.hardware.ramSeated[i]), reason: boot.stage === "no-display-beep" ? "Monitor still shows No Signal with memory beeps (clean DIMM slots & reseat RAM)." : "POST display restored, single short beep!" };
    case "fault.no_post":
      return { fixed: s.hardware.cpu8pin && s.hardware.thermalPaste && s.hardware.heatsink && boot.stage !== "no-post-shutdown", reason: !s.hardware.cpu8pin || !s.hardware.thermalPaste ? "Reconnect 8-pin EPS CPU power and apply thermal paste under heatsink." : "CPU thermal & power stable — POST succeeded!" };
    case "fault.cmos":
      return { fixed: s.hardware.cmosBattery && s.hardware.cmosVoltage >= 2.8 && s.bios.saved && s.bios.dateCorrect && s.bios.bootOrder[0] === "SSD", reason: s.hardware.cmosVoltage < 2.8 ? "CR2032 battery is still below 2.8V." : !s.bios.saved || s.bios.bootOrder[0] !== "SSD" ? "Set current BIOS date, put SSD #1 in Boot Order, and press F10 Save." : "New CR2032 3.0V installed and BIOS configuration saved!" };
    case "fault.no_boot":
      return { fixed: boot.stage === "os", reason: boot.stage === "os" ? "Booted cleanly into installed Windows OS!" : `Still failing with: ${boot.title} (reconnect SATA cable and set SSD #1 in BIOS).` };
    case "fault.driver": {
      const ok = Object.values(s.machines.client.drivers).every((v) => v === "ok");
      return { fixed: ok, reason: ok ? "All client Device Manager drivers report Working Properly!" : "One or more devices in PC-CLIENT01 Device Manager still show a yellow '!'." };
    }
    case "fault.lan_tester": {
      const ok = !!s.cable.endA && !!s.cable.endB && s.cable.crimpedA && s.cable.crimpedB && s.cable.openPins.length === 0 && T568B.every((c, i) => s.cable.endA![i] === c && s.cable.endB![i] === c);
      return { fixed: ok, reason: ok ? "RJ45 re-crimped to T568B: LEDs 1→8 light sequentially!" : "Cable still has swapped or open conductors — cut, align T568B on End B, and re-crimp." };
    }
    case "fault.apipa": {
      const eff = effectiveIp(s, "client");
      const ok = eff.state === "connected" && eff.source === "dhcp" && !eff.ip.startsWith("169.254.");
      return { fixed: ok, reason: ok ? `PC-CLIENT01 leased valid IP ${eff.ip} from SRV-DC01!` : `Client still has ${eff.ip || "no IP"} (${eff.source}). Start DHCP Server, activate scope, and run ipconfig /renew on client.` };
    }
    case "fault.dns": {
      const r = resolve(s, "client", t.domain, { dnsOnly: true });
      const ok = r.ip === t.serverIp && domainJoinError(s, "client", t.domain) === null && !s.machines.client.dnsCache.some((c) => c.ip !== t.serverIp);
      return { fixed: ok, reason: ok ? `${t.domain} resolves to ${t.serverIp} and stale DNS cache flushed!` : `Client cannot resolve ${t.domain} to ${t.serverIp} (point client DNS to ${t.serverIp} and run ipconfig /flushdns).` };
    }
    case "fault.rto": {
      const srvIp = effectiveIp(s, "server").ip;
      const cliIp = effectiveIp(s, "client").ip;
      const p1 = ping(s, "client", srvIp);
      const p2 = ping(s, "server", cliIp);
      const ok = p1.ok && p2.ok;
      return { fixed: ok, reason: ok ? "Bidirectional ICMP ping between SRV-DC01 and PC-CLIENT01 replies <1ms!" : "Ping still timing out — check subnet/gateway and enable ICMPv4 Echo Request-In on Windows Firewall." };
    }
    case "fault.access_denied": {
      const u = t.users[0]?.username ?? "jdelacruz";
      const acc = shareAccess(s, u, t.shareName, true, "client");
      const gp = computeGroupPolicy(s, "client");
      const ok = acc.ok && gp.redirected.length >= 2 && s.machines.client.redirectedFolders.length >= 2;
      return { fixed: ok, reason: ok ? `Share & NTFS permissions granted and Folder Redirection active for ${u}!` : "Grant Domain Users/OU Change (Share) + Modify (NTFS) on SRV-DC01, then run gpupdate /force on PC-CLIENT01." };
    }
    default: {
      const eff = effectiveIp(s, "client");
      const ok = eff.state === "connected" && eff.source !== "apipa";
      return { fixed: ok, reason: ok ? "System connectivity verified!" : "Fault symptom still active." };
    }
  }
}
