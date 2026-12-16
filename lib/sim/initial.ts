import type {
  BiosState,
  CableState,
  DiskState,
  HardwareState,
  LabState,
  Machine,
  RouterState,
  ServerState,
  TopologyState,
  UsbMedia,
} from "./types";

export const LAB_STATE_VERSION = 1;

function baseMachine(key: "server" | "client"): Machine {
  const isServer = key === "server";
  return {
    key,
    hostname: isServer ? "WIN-8K2J4L1QX7" : "DESKTOP-7H3KQ2P",
    pendingHostname: null,
    os: isServer ? "Windows Server 2022 Standard" : "Windows 11 Pro",
    powered: true,
    pendingReboot: false,
    workgroup: "WORKGROUP",
    domain: null,
    pendingDomain: null,
    loggedInUser: isServer ? "Administrator" : "Trainee",
    nic: {
      name: "Ethernet0",
      mac: isServer ? "00-15-5D-0A-01-01" : "00-15-5D-0A-01-14",
      cableConnected: true,
      enabled: true,
      dhcp: true,
      ip: "",
      mask: "",
      gateway: "",
      dnsAuto: true,
      dns1: "",
      dns2: "",
      lease: null,
      apipa: isServer ? "169.254.23.11" : "169.254.118.42",
    },
    dnsCache: [],
    firewall: { enabled: true, icmpEchoIn: false, fileAndPrinterSharing: false, remoteDesktop: false },
    rdpEnabled: false,
    networkProfile: "Public",
    networkDiscovery: false,
    fileAndPrinterSharing: false,
    services: isServer
      ? { Spooler: "Running", LanmanServer: "Running", Netlogon: "Stopped", "DNS Server": "Stopped", "DHCP Server": "Stopped", "Active Directory Domain Services": "Stopped", TermService: "Stopped" }
      : { Spooler: "Running", LanmanServer: "Running", Dnscache: "Running", Dhcp: "Running", TermService: "Stopped" },
    drivers: { chipset: "ok", display: "ok", network: "ok", audio: "ok" },
    software: [],
    shares: [],
    gpLastApplied: null,
    redirectedFolders: [],
    mappedPrinters: [],
  };
}

export function initialServer(): ServerState {
  return {
    roles: { ADDS: false, DNS: false, DHCP: false, PRINT: false, FILE: true },
    isDomainController: false,
    domainName: null,
    netbiosName: null,
    dsrmPassword: null,
    ous: [],
    users: [],
    groups: [
      { name: "Domain Users", members: [] },
      { name: "Domain Admins", members: ["Administrator"] },
    ],
    passwordPolicy: { minLength: 7, complexity: true, maxAgeDays: 42, lockoutThreshold: 0 },
    dhcp: { authorized: false, scopes: [] },
    dnsZones: [],
    gpos: [],
    printers: [],
  };
}

export function initialRouter(): RouterState {
  return {
    adminIp: "192.168.0.1",
    adminPassword: "admin",
    wanType: "DHCP",
    wanStatic: { ip: "", mask: "", gateway: "", dns: "" },
    pppoe: { username: "", password: "" },
    lanIp: "192.168.0.1",
    lanMask: "255.255.255.0",
    dhcpEnabled: true,
    poolStart: "192.168.0.100",
    poolEnd: "192.168.0.199",
    leaseMinutes: 120,
    ssid: "TP-Link_4F2A",
    ssidBroadcast: true,
    security: "None",
    psk: "",
    channel: "Auto",
    band: "2.4 GHz",
    macFilter: { enabled: false, mode: "allow", list: [] },
    saved: false,
  };
}

export function initialTopology(): TopologyState {
  return { serverToSwitch: true, clientToSwitch: true, switchToRouter: true, switchPowered: true };
}

export function emptyHardware(): HardwareState {
  return {
    cpu: false,
    cpuAligned: false,
    thermalPaste: false,
    heatsink: false,
    cpuFanConnected: false,
    ram: [false, false, false, false],
    ramSeated: [false, false, false, false],
    dimmDusty: false,
    cmosBattery: false,
    cmosVoltage: 3.0,
    gpu: false,
    nicCard: false,
    atx24: false,
    cpu8pin: false,
    sataData: false,
    sataPower: false,
    storageMounted: false,
    frontPanel: {},
    caseClosed: false,
    powered: false,
  };
}

/** A fully, correctly assembled PC (dual-channel RAM in A2/B2). Used by COC 4. */
export function assembledHardware(): HardwareState {
  return {
    cpu: true,
    cpuAligned: true,
    thermalPaste: true,
    heatsink: true,
    cpuFanConnected: true,
    ram: [false, true, false, true],
    ramSeated: [false, true, false, true],
    dimmDusty: false,
    cmosBattery: true,
    cmosVoltage: 3.0,
    gpu: true,
    nicCard: false,
    atx24: true,
    cpu8pin: true,
    sataData: true,
    sataPower: true,
    storageMounted: true,
    frontPanel: {
      PWR_SW: "PWR_SW",
      RESET_SW: "RESET_SW",
      HDD_LED: "HDD_LED",
      "POWER_LED+": "POWER_LED+",
      "POWER_LED-": "POWER_LED-",
    },
    caseClosed: true,
    powered: false,
  };
}

export function initialBios(): BiosState {
  return {
    sataMode: "IDE",
    bootMode: "UEFI",
    secureBoot: true,
    bootOrder: ["SSD", "DVD", "USB", "Network"],
    date: "2026-12-12",
    dateCorrect: true,
    saved: false,
  };
}

export function initialUsb(): UsbMedia {
  return { created: false, iso: null, scheme: null, target: null, fileSystem: null };
}

export function initialDisk(): DiskState {
  return { sizeGb: 480, style: "Uninitialized", partitions: [], osInstalled: null, osInstalledOnLetter: null };
}

/** Disk after a correct Windows install (System Reserved + C: + D:). */
export function installedDisk(os = "Windows 11 Pro"): DiskState {
  return {
    sizeGb: 480,
    style: "GPT",
    partitions: [
      { label: "System Reserved", letter: null, sizeGb: 0.5, fs: "FAT32", formatted: true, type: "System" },
      { label: "System", letter: "C", sizeGb: 200, fs: "NTFS", formatted: true, type: "Primary" },
      { label: "Data", letter: "D", sizeGb: 279.5, fs: "NTFS", formatted: true, type: "Primary" },
    ],
    osInstalled: os,
    osInstalledOnLetter: "C",
  };
}

export function initialCable(): CableState {
  return { endA: null, endB: null, crimpedA: false, crimpedB: false, openPins: [], lastTest: null };
}

export function initialLabState(): LabState {
  return {
    version: LAB_STATE_VERSION,
    activeMachine: "server",
    machines: { server: baseMachine("server"), client: baseMachine("client") },
    server: initialServer(),
    router: initialRouter(),
    topology: initialTopology(),
    hardware: emptyHardware(),
    bios: initialBios(),
    usb: initialUsb(),
    disk: initialDisk(),
    cable: initialCable(),
    activeFaults: [],
    completed: {},
    scratch: {},
    updatedAt: Date.now(),
  };
}
