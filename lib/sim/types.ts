// ════════════════════════════════════════════════════════════════════════════
// Virtual Lab state model — shared by COC 1–4, the Virtual Computer and CMD.
// Everything here is plain JSON so it can be persisted to localStorage and to
// the `trainee_progress.lab_state` jsonb column.
// ════════════════════════════════════════════════════════════════════════════

export type MachineKey = "server" | "client";
export type ServiceState = "Running" | "Stopped";
export type DriverState = "ok" | "missing" | "corrupted";
export type DriverKey = "chipset" | "display" | "network" | "audio";
export type NetworkProfile = "Public" | "Private" | "Domain";
export type ShareLevel = "Read" | "Change" | "Full Control";
export type NtfsRight = "Read" | "Read & Execute" | "Write" | "Modify" | "Full Control";

export interface NicConfig {
  name: string; // "Ethernet0"
  mac: string; // "00-15-5D-0A-01-01"
  cableConnected: boolean;
  enabled: boolean;
  dhcp: boolean; // "Obtain an IP address automatically"
  ip: string; // static values (used when dhcp=false)
  mask: string;
  gateway: string;
  dnsAuto: boolean; // "Obtain DNS server address automatically"
  dns1: string;
  dns2: string;
  /** Lease obtained from a DHCP server (when dhcp=true). null => not leased (APIPA). */
  lease: { ip: string; mask: string; gateway: string; dns: string[]; server: string; obtainedAt: number } | null;
  /** Deterministic APIPA address used when DHCP fails. */
  apipa: string;
}

export interface FirewallRules {
  enabled: boolean; // all profiles
  icmpEchoIn: boolean; // "File and Printer Sharing (Echo Request - ICMPv4-In)"
  fileAndPrinterSharing: boolean; // SMB-In
  remoteDesktop: boolean; // RDP-In (TCP 3389)
}

export interface SharePermission {
  principal: string; // "Everyone", "CSS\\Domain Users", "CSS\\CSS-Trainees"
  level: ShareLevel;
}
export interface NtfsPermission {
  principal: string;
  rights: NtfsRight;
}
export interface SharedFolder {
  name: string; // share name e.g. "RedirectedFolders"
  path: string; // "C:\\Shares\\RedirectedFolders"
  sharePerms: SharePermission[];
  ntfsPerms: NtfsPermission[];
}

export interface Machine {
  key: MachineKey;
  hostname: string;
  pendingHostname: string | null; // applied on reboot
  os: string;
  powered: boolean;
  pendingReboot: boolean;
  workgroup: string;
  domain: string | null; // joined AD domain (client) / own domain (DC)
  pendingDomain: string | null; // applied on reboot
  loggedInUser: string; // "Administrator" | "CSS\\jdelacruz"
  nic: NicConfig;
  dnsCache: { name: string; ip: string }[];
  firewall: FirewallRules;
  rdpEnabled: boolean;
  networkProfile: NetworkProfile;
  networkDiscovery: boolean;
  fileAndPrinterSharing: boolean;
  services: Record<string, ServiceState>; // "DHCP Server", "DNS Server", "Spooler", "Netlogon", ...
  drivers: Record<DriverKey, DriverState>;
  software: string[];
  shares: SharedFolder[];
  gpLastApplied: number | null;
  /** Folders currently redirected for the logged-on user (client) */
  redirectedFolders: { folder: "Desktop" | "Documents"; target: string }[];
  mappedPrinters: string[];
}

export type ServerRole = "ADDS" | "DNS" | "DHCP" | "PRINT" | "FILE";

export interface AdUser {
  username: string; // sAMAccountName
  firstName: string;
  lastName: string;
  ou: string; // OU name
  password: string;
  mustChangePassword: boolean;
  passwordNeverExpires: boolean;
  enabled: boolean;
}

export interface DhcpScope {
  name: string;
  start: string;
  end: string;
  mask: string;
  router: string;
  dns: string;
  domainName: string;
  exclusions: { start: string; end: string }[];
  active: boolean;
  leaseDays: number;
}

export interface DnsRecord {
  name: string; // "@", "srv-dc01", "pc-client01"
  type: "A" | "CNAME" | "PTR" | "SRV" | "NS" | "SOA";
  value: string;
}

export interface Gpo {
  name: string;
  linkedTo: string | null; // OU name or domain
  enabled: boolean;
  folderRedirection: { desktop: string | null; documents: string | null };
  passwordPolicy?: { minLength: number; complexity: boolean; maxAgeDays: number };
}

export interface ServerState {
  roles: Record<ServerRole, boolean>;
  isDomainController: boolean;
  domainName: string | null; // "css.local"
  netbiosName: string | null; // "CSS"
  dsrmPassword: string | null;
  ous: string[];
  users: AdUser[];
  groups: { name: string; members: string[] }[];
  passwordPolicy: { minLength: number; complexity: boolean; maxAgeDays: number; lockoutThreshold: number };
  dhcp: { authorized: boolean; scopes: DhcpScope[] };
  dnsZones: { name: string; records: DnsRecord[] }[];
  gpos: Gpo[];
  printers: { name: string; driver: string; shared: boolean; shareName: string }[];
}

export interface RouterState {
  adminIp: string; // "192.168.1.1" | "192.168.0.1"
  adminPassword: string;
  wanType: "DHCP" | "Static IP" | "PPPoE";
  wanStatic: { ip: string; mask: string; gateway: string; dns: string };
  pppoe: { username: string; password: string };
  lanIp: string;
  lanMask: string;
  dhcpEnabled: boolean;
  poolStart: string;
  poolEnd: string;
  leaseMinutes: number;
  ssid: string;
  ssidBroadcast: boolean;
  security: "None" | "WEP" | "WPA-PSK" | "WPA2-PSK" | "WPA2/WPA3";
  psk: string;
  channel: number | "Auto";
  band: "2.4 GHz" | "5 GHz";
  macFilter: { enabled: boolean; mode: "allow" | "deny"; list: { mac: string; label: string }[] };
  saved: boolean;
}

export interface TopologyState {
  serverToSwitch: boolean;
  clientToSwitch: boolean;
  switchToRouter: boolean;
  switchPowered: boolean;
}

// ─── COC 1 hardware rig ─────────────────────────────────────────────────────
export type FrontPanelPin = "PWR_SW" | "RESET_SW" | "HDD_LED" | "POWER_LED+" | "POWER_LED-";

export interface HardwareState {
  /** Parts physically mounted. */
  cpu: boolean;
  cpuAligned: boolean; // golden triangle matched
  thermalPaste: boolean;
  heatsink: boolean;
  cpuFanConnected: boolean;
  ram: [boolean, boolean, boolean, boolean]; // DIMM_A1, A2, B1, B2 (installed)
  ramSeated: [boolean, boolean, boolean, boolean]; // latches clicked
  dimmDusty: boolean;
  cmosBattery: boolean;
  cmosVoltage: number; // 3.0 good, < 2.5 dead
  gpu: boolean;
  nicCard: boolean;
  atx24: boolean;
  cpu8pin: boolean;
  sataData: boolean;
  sataPower: boolean;
  storageMounted: boolean;
  frontPanel: Partial<Record<FrontPanelPin, FrontPanelPin>>; // headerPin -> connected cable
  caseClosed: boolean;
  powered: boolean;
}

export interface BiosState {
  sataMode: "IDE" | "AHCI" | "RAID";
  bootMode: "UEFI" | "Legacy";
  secureBoot: boolean;
  bootOrder: ("USB" | "SSD" | "DVD" | "Network")[];
  date: string; // YYYY-MM-DD as shown in BIOS
  dateCorrect: boolean;
  saved: boolean;
}

export interface UsbMedia {
  created: boolean;
  iso: string | null; // "Win11_23H2_English_x64.iso"
  scheme: "GPT" | "MBR" | null;
  target: "UEFI (non CSM)" | "BIOS or UEFI-CSM" | null;
  fileSystem: "NTFS" | "FAT32" | null;
}

export interface Partition {
  label: string; // "System Reserved", "System (C:)", "Data (D:)"
  letter: string | null;
  sizeGb: number;
  fs: "NTFS" | "FAT32" | "RAW";
  formatted: boolean;
  type: "System" | "Primary" | "Recovery" | "MSR";
}

export interface DiskState {
  sizeGb: number;
  style: "GPT" | "MBR" | "Uninitialized";
  partitions: Partition[];
  osInstalled: string | null; // "Windows 11 Pro" | "Windows Server 2022"
  osInstalledOnLetter: string | null;
}

// ─── COC 2 cabling results ──────────────────────────────────────────────────
export type WireColor =
  | "white-orange"
  | "orange"
  | "white-green"
  | "blue"
  | "white-blue"
  | "green"
  | "white-brown"
  | "brown";

export interface CableState {
  endA: WireColor[] | null; // pin 1..8
  endB: WireColor[] | null;
  crimpedA: boolean;
  crimpedB: boolean;
  /** Injected physical defects: pin index (0-7) that is open */
  openPins: number[];
  lastTest: ("ok" | "open" | "short" | "crossed")[] | null;
}

export interface LabState {
  version: number;
  activeMachine: MachineKey;
  machines: Record<MachineKey, Machine>;
  server: ServerState;
  router: RouterState;
  topology: TopologyState;
  hardware: HardwareState;
  bios: BiosState;
  usb: UsbMedia;
  disk: DiskState;
  cable: CableState;
  /** Fault ids currently injected by COC 4 lab or admin. */
  activeFaults: string[];
  /** Free-form per-module progress (step keys completed). */
  completed: Record<string, boolean>;
  /** Module-specific persistent state (e.g. scratch['coc2.client']). */
  scratch: Record<string, unknown>;
  updatedAt: number;
}
