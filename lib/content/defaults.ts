// ════════════════════════════════════════════════════════════════════════════
// Default curriculum content. The Admin CMS (admin_scenarios table) overrides
// any entry with the same `key` and can add new entries or disable defaults.
// ════════════════════════════════════════════════════════════════════════════
import type { AdminScenario, CocId } from "@/lib/types";

type Def = Omit<AdminScenario, "id" | "updated_at">;

const step = (coc: CocId, key: string, title: string, description: string, sort: number, points = 1): Def => ({
  coc,
  kind: "checklist_step",
  key,
  title,
  description,
  config: { points },
  enabled: true,
  sort_order: sort,
});

// ─── PEC checklist steps (step_key values used by assessment logs) ──────────
export const DEFAULT_STEPS: Def[] = [
  // COC 1
  step(1, "coc1.ohs.ppe", "Wear anti-static wrist strap / PPE before handling components", "Clip the ESD wrist strap to unpainted chassis metal before touching any part.", 10),
  step(1, "coc1.ohs.tools", "Select the correct tools for the task", "Phillips screwdriver, thermal paste, multimeter, LAN tester, crimping tool.", 20),
  step(1, "coc1.asm.cpu", "Install CPU with correct socket alignment (golden triangle)", "Lift the retention lever, match the triangle marker, drop in without force.", 30),
  step(1, "coc1.asm.paste", "Apply thermal paste (pea-sized) on the CPU IHS", "", 40),
  step(1, "coc1.asm.cooler", "Mount CPU heatsink/fan and connect CPU_FAN header", "", 50),
  step(1, "coc1.asm.ram", "Install RAM in dual-channel slots (A2 + B2) and lock latches", "", 60),
  step(1, "coc1.asm.cmos", "Install CR2032 CMOS battery", "", 70),
  step(1, "coc1.asm.expansion", "Install GPU / NIC expansion card in PCIe slot", "", 80),
  step(1, "coc1.asm.power", "Connect ATX 24-pin and 4/8-pin EPS CPU power", "", 90),
  step(1, "coc1.asm.sata", "Connect SATA data and SATA power to storage drive", "", 100),
  step(1, "coc1.asm.frontpanel", "Connect front-panel headers (PWR_SW, RESET_SW, HDD_LED, POWER_LED +/-)", "", 110),
  step(1, "coc1.asm.disassembly", "Disassemble system in the correct reverse order", "", 115),
  step(1, "coc1.usb.rufus", "Create bootable USB in Rufus (scheme/target match firmware)", "", 120),
  step(1, "coc1.bios.ahci", "Enter BIOS/UEFI (Del/F2) and set SATA mode to AHCI", "", 130),
  step(1, "coc1.bios.boot", "Set boot order with USB first", "", 140),
  step(1, "coc1.bios.save", "Save & Exit BIOS (F10)", "", 150),
  step(1, "coc1.os.partition", "Create partitions: System Reserved + C: (System) + D: (Data)", "", 160),
  step(1, "coc1.os.install", "Install Windows 10/11 or Windows Server", "", 170),
  step(1, "coc1.drv.devmgr", "Verify drivers in Device Manager (chipset, display, network, audio)", "", 180),
  step(1, "coc1.sw.install", "Install essential software (archiver, PDF reader, antivirus, office suite)", "", 190),

  // COC 2
  step(2, "coc2.cable.straight", "Terminate a straight-through cable (T568B both ends)", "", 10),
  step(2, "coc2.cable.crossover", "Terminate a crossover cable (T568A ↔ T568B)", "", 20),
  step(2, "coc2.punch.patch", "Punch-down termination on patch panel (T568B)", "", 30),
  step(2, "coc2.punch.jack", "Punch-down termination on modular jack / I/O port", "", 40),
  step(2, "coc2.test.lan", "LAN tester: all 8 LEDs pass in correct sequence", "", 50),
  step(2, "coc2.router.wan", "Configure router WAN connection type", "", 60),
  step(2, "coc2.router.lan", "Configure router LAN IP address and subnet mask", "", 70),
  step(2, "coc2.router.dhcp", "Configure router DHCP server pool range", "", 80),
  step(2, "coc2.router.wireless", "Configure SSID, WPA2-PSK password and channel", "", 90),
  step(2, "coc2.router.mac", "Configure MAC address filtering", "", 100),
  step(2, "coc2.client.ipv4", "Configure client adapter IPv4 (IP, mask, gateway, DNS)", "", 110),
  step(2, "coc2.client.sharing", "Set network profile, Network Discovery, File & Printer Sharing", "", 120),
  step(2, "coc2.client.share", "Create shared folder with correct permissions", "", 130),

  // COC 3
  step(3, "coc3.pre.rename", "Rename server to target hostname", "", 10),
  step(3, "coc3.pre.ip", "Set server static IPv4 address", "", 20),
  step(3, "coc3.pre.firewall", "Configure Windows Firewall rules (ICMPv4 Echo, File & Printer Sharing)", "", 30),
  step(3, "coc3.pre.rdp", "Enable Remote Desktop", "", 40),
  step(3, "coc3.roles.install", "Install AD DS, DNS, DHCP, Print and File & Storage roles", "", 50),
  step(3, "coc3.ad.promote", "Promote server to Domain Controller (new forest)", "", 60),
  step(3, "coc3.ad.ou", "Create Organizational Units", "", 70),
  step(3, "coc3.ad.users", "Create domain users with password policy", "", 80),
  step(3, "coc3.dhcp.scope", "Create, activate and authorize DHCP IPv4 scope with exclusions", "", 90),
  step(3, "coc3.gpo.share", "Create shared network folder with NTFS/Share permissions", "", 100),
  step(3, "coc3.gpo.redirect", "Configure Folder Redirection (Desktop/Documents) via GPMC", "", 110),
  step(3, "coc3.gpo.update", "Run gpupdate /force", "", 120),
  step(3, "coc3.client.dns", "Point client Preferred DNS to the server IP", "", 130),
  step(3, "coc3.client.join", "Join client to the domain and reboot", "", 140),
  step(3, "coc3.client.login", "Log in to the client with a domain user account", "", 150),
  step(3, "coc3.client.verify", "Verify redirected folders and file/printer sharing", "", 160),
];

// ─── Target configurations ──────────────────────────────────────────────────
export interface Coc2RouterTarget {
  adminIp: string;
  wanType: "DHCP" | "Static IP" | "PPPoE";
  lanIp: string;
  lanMask: string;
  poolStart: string;
  poolEnd: string;
  ssid: string;
  security: "WPA2-PSK";
  psk: string;
  channel: number;
  macAllow: { mac: string; label: string }[];
}
export interface Coc2ClientTarget {
  ip: string;
  mask: string;
  gateway: string;
  dns1: string;
  dns2: string;
  networkProfile: "Private" | "Domain";
  shareName: string;
  sharePrincipal: string;
  shareLevel: "Read" | "Change" | "Full Control";
}
export interface Coc3Target {
  serverHostname: string;
  serverIp: string;
  serverMask: string;
  serverGateway: string;
  domain: string;
  netbios: string;
  ous: string[];
  users: { username: string; firstName: string; lastName: string; ou: string }[];
  scope: { name: string; start: string; end: string; mask: string; router: string; exclusionStart: string; exclusionEnd: string };
  shareName: string;
  sharePath: string;
  redirectGpo: string;
  redirectOu: string;
  clientHostname: string;
  printerName: string;
}

export const DEFAULT_TARGETS: Def[] = [
  {
    coc: 2,
    kind: "target_config",
    key: "target.coc2.router",
    title: "Wireless router target configuration",
    description: "Values the trainee must configure on the simulated router admin page.",
    enabled: true,
    sort_order: 1,
    config: {
      adminIp: "192.168.0.1",
      wanType: "DHCP",
      lanIp: "192.168.1.1",
      lanMask: "255.255.255.0",
      poolStart: "192.168.1.100",
      poolEnd: "192.168.1.150",
      ssid: "CSS-NCII-LAB",
      security: "WPA2-PSK",
      psk: "Tesda@2026",
      channel: 6,
      macAllow: [{ mac: "00-15-5D-0A-01-14", label: "PC-CLIENT01" }],
    } satisfies Coc2RouterTarget as unknown as Record<string, unknown>,
  },
  {
    coc: 2,
    kind: "target_config",
    key: "target.coc2.client",
    title: "Client adapter & sharing target",
    description: "Static IPv4 and sharing settings for PC-CLIENT01 in the COC 2 network lab.",
    enabled: true,
    sort_order: 2,
    config: {
      ip: "192.168.1.20",
      mask: "255.255.255.0",
      gateway: "192.168.1.1",
      dns1: "192.168.1.1",
      dns2: "8.8.8.8",
      networkProfile: "Private",
      shareName: "CSS-Shared",
      sharePrincipal: "Everyone",
      shareLevel: "Change",
    } satisfies Coc2ClientTarget as unknown as Record<string, unknown>,
  },
  {
    coc: 3,
    kind: "target_config",
    key: "target.coc3.server",
    title: "Server / domain target configuration",
    description: "Hostname, IP plan, domain, OUs, users, DHCP scope and folder redirection targets.",
    enabled: true,
    sort_order: 1,
    config: {
      serverHostname: "SRV-DC01",
      serverIp: "192.168.10.1",
      serverMask: "255.255.255.0",
      serverGateway: "192.168.10.254",
      domain: "css.local",
      netbios: "CSS",
      ous: ["CSS-Trainees", "CSS-Staff"],
      users: [
        { username: "jdelacruz", firstName: "Juan", lastName: "Dela Cruz", ou: "CSS-Trainees" },
        { username: "msantos", firstName: "Maria", lastName: "Santos", ou: "CSS-Staff" },
      ],
      scope: {
        name: "CSS-LAN",
        start: "192.168.10.100",
        end: "192.168.10.200",
        mask: "255.255.255.0",
        router: "192.168.10.254",
        exclusionStart: "192.168.10.100",
        exclusionEnd: "192.168.10.110",
      },
      shareName: "RedirectedFolders",
      sharePath: "C:\\Shares\\RedirectedFolders",
      redirectGpo: "CSS Folder Redirection",
      redirectOu: "CSS-Trainees",
      clientHostname: "PC-CLIENT01",
      printerName: "CSS-LaserJet",
    } satisfies Coc3Target as unknown as Record<string, unknown>,
  },
];

// ─── COC 4 fault-injection scenarios ────────────────────────────────────────
export interface FaultDef {
  symptom: string;
  causes: string[];
  fixSteps: string[];
  area: "hardware" | "boot" | "driver" | "cabling" | "network" | "server";
  difficulty: "Easy" | "Medium" | "Hard";
}

const fault = (key: string, title: string, sort: number, f: FaultDef): Def => ({
  coc: 4,
  kind: "fault",
  key,
  title,
  description: f.symptom,
  config: f as unknown as Record<string, unknown>,
  enabled: true,
  sort_order: sort,
});

export const DEFAULT_FAULTS: Def[] = [
  fault("fault.no_display", "No Display / Continuous Beep Codes", 1, {
    symptom: "PC powers on, fans spin, monitor shows 'No Signal' and the speaker gives continuous long beeps.",
    causes: ["RAM module not fully seated (latches open)", "Dusty / oxidized DIMM slot or RAM contacts"],
    fixSteps: ["Power off and unplug the PSU", "Wear the anti-static wrist strap and discharge static", "Release the RAM latches and remove the modules", "Clean the gold contacts (eraser) and blow dust out of the DIMM slots", "Reseat RAM in A2/B2 until both latches click", "Power on and confirm POST / single short beep"],
    area: "hardware",
    difficulty: "Easy",
  }),
  fault("fault.no_post", "Fans Spin, No POST / Immediate Shutdown", 2, {
    symptom: "Fans spin for a few seconds then the PC shuts down; no POST screen.",
    causes: ["4/8-pin ATX12V (EPS) CPU power not connected", "Missing thermal paste or loose heatsink → CPU thermal trip"],
    fixSteps: ["Power off and unplug", "Check the 4/8-pin CPU power connector near the CPU socket and reconnect firmly", "Remove the heatsink, clean old paste, apply a pea-sized dot of thermal paste", "Reseat and tighten the heatsink, reconnect CPU_FAN", "Power on and verify POST"],
    area: "hardware",
    difficulty: "Medium",
  }),
  fault("fault.cmos", "CMOS Checksum Error / Incorrect Date & Time", 3, {
    symptom: "Boot shows 'CMOS Checksum Bad' and the clock resets to 01/01/2009 on every boot.",
    causes: ["Dead CR2032 CMOS battery (< 2.5 V)"],
    fixSteps: ["Power off and unplug", "Measure the CR2032 with a multimeter (should read ~3.0 V)", "Replace with a new CR2032 battery", "Enter BIOS (Del/F2), set correct date/time, AHCI and boot order", "Save & Exit (F10)"],
    area: "boot",
    difficulty: "Easy",
  }),
  fault("fault.no_boot", "No Bootable Device / Operating System Not Found", 4, {
    symptom: "After POST: 'No bootable device -- insert boot disk' or 'Reboot and Select proper Boot device'.",
    causes: ["SATA data/power cable disconnected", "Wrong boot priority in BIOS", "GPT/MBR partition scheme does not match UEFI/Legacy boot mode (Rufus)"],
    fixSteps: ["Check SATA data and power cables at both drive and motherboard", "Enter BIOS and confirm the drive is detected", "Fix boot order (SSD/Windows Boot Manager first, or USB first for install)", "If installing: recreate the USB in Rufus with GPT + UEFI (non CSM) for UEFI or MBR + BIOS for Legacy", "Save & Exit (F10)"],
    area: "boot",
    difficulty: "Medium",
  }),
  fault("fault.driver", "Yellow Exclamation Mark in Device Manager", 5, {
    symptom: "No audio / no LAN / low resolution display; Device Manager shows a yellow '!' on a device.",
    causes: ["Missing or corrupted device driver"],
    fixSteps: ["Open Device Manager (devmgmt.msc)", "Right-click the device with the yellow '!' → Update driver", "Install from the driver disc / DriverPack / manufacturer package", "Restart if prompted and confirm the '!' is gone"],
    area: "driver",
    difficulty: "Easy",
  }),
  fault("fault.lan_tester", "LAN Tester Skips LED or Lights Out of Order", 6, {
    symptom: "LAN tester shows 1-2-3-6-5-4-7-8 or one LED never lights.",
    causes: ["Open wire (not fully inserted / not crimped)", "Swapped pair in the RJ45 (pinout mismatch)"],
    fixSteps: ["Cut off the faulty RJ45 connector", "Re-strip ~1.5 cm of jacket, untwist and straighten pairs", "Arrange in T568B order: W-O, O, W-G, B, W-B, G, W-Br, Br", "Trim evenly, insert fully until copper reaches the tip, re-crimp", "Re-test: LEDs must light 1→8 in order on both ends"],
    area: "cabling",
    difficulty: "Easy",
  }),
  fault("fault.apipa", "APIPA Address (169.254.x.x) on Client", 7, {
    symptom: "ipconfig on the client shows Autoconfiguration IPv4 Address 169.254.x.x.",
    causes: ["DHCP Server service stopped", "DHCP scope not activated or server not authorized", "Network cable unplugged"],
    fixSteps: ["Check the physical link / cable on the client", "On the server, start the DHCP Server service", "In the DHCP console, authorize the server and activate the scope", "On the client run ipconfig /release then ipconfig /renew", "Confirm the client receives an address from the scope"],
    area: "network",
    difficulty: "Medium",
  }),
  fault("fault.dns", "Can Ping IP but Not Domain / Cannot Join Domain", 8, {
    symptom: "ping 192.168.10.1 replies, but ping css.local fails and domain join reports the AD DC could not be contacted.",
    causes: ["Client Preferred DNS not pointing to the server IP", "DNS Server service stopped on the DC"],
    fixSteps: ["On the server confirm the DNS Server service is running", "On the client set Preferred DNS to the server IP (192.168.10.1)", "Run ipconfig /flushdns", "Verify with nslookup css.local and ping css.local", "Retry the domain join"],
    area: "network",
    difficulty: "Medium",
  }),
  fault("fault.rto", "'Request Timed Out' Between Server and Client", 9, {
    symptom: "ping between SRV-DC01 and PC-CLIENT01 returns 'Request timed out'.",
    causes: ["Subnet mask mismatch", "Wrong default gateway", "Windows Firewall blocking ICMPv4 Echo Request"],
    fixSteps: ["Run ipconfig on both machines and compare network/subnet", "Correct the subnet mask / default gateway", "Enable 'File and Printer Sharing (Echo Request - ICMPv4-In)' inbound rule", "Ping again"],
    area: "network",
    difficulty: "Medium",
  }),
  fault("fault.access_denied", "Access Denied on Shared Folder / Folder Redirection Fails", 10, {
    symptom: "Opening \\\\SRV-DC01\\RedirectedFolders returns 'Access is denied' and Folder Redirection fails at logon.",
    causes: ["Missing NTFS Security permissions", "Missing Share permissions"],
    fixSteps: ["On the server open folder Properties → Sharing → Advanced Sharing → Permissions", "Grant the target OU group/Domain Users Change (or Full Control)", "Security tab → Edit → grant Modify to the same group", "On the client run gpupdate /force and log off/on", "Verify Desktop/Documents are redirected"],
    area: "server",
    difficulty: "Hard",
  }),
];

export const DEFAULT_CONTENT: Def[] = [...DEFAULT_STEPS, ...DEFAULT_TARGETS, ...DEFAULT_FAULTS];
