import { Terminal, Wifi, MonitorCog, Shield, Cpu, Cog, FolderOpen, Printer } from "lucide-react";
import type { VosAppDef } from "./types";
import { CmdApp } from "./apps/Cmd";
import { NetworkSettingsApp } from "./apps/NetworkSettings";
import { SystemPropertiesApp } from "./apps/SystemProperties";
import { DeviceManagerApp, FirewallApp, ServicesApp } from "./apps/SystemTools";
import { ExplorerApp, PrintersApp } from "./apps/Explorer";
import { SERVER_APPS } from "./apps/server";

export const ALL_APPS: VosAppDef[] = [
  ...SERVER_APPS,
  { id: "cmd", title: "Command Prompt", icon: Terminal, machines: ["server", "client"], category: "tools", component: CmdApp, defaultSize: { w: 680, h: 430 }, desktop: true, pinned: true },
  { id: "network-settings", title: "Network & IPv4", icon: Wifi, machines: ["server", "client"], category: "network", component: NetworkSettingsApp, defaultSize: { w: 680, h: 480 }, desktop: true, pinned: true },
  { id: "system-properties", title: "System Properties", icon: MonitorCog, machines: ["server", "client"], category: "system", component: SystemPropertiesApp, defaultSize: { w: 620, h: 460 }, desktop: true, pinned: true },
  { id: "file-explorer", title: "File Explorer", icon: FolderOpen, machines: ["server", "client"], category: "system", component: ExplorerApp, defaultSize: { w: 660, h: 440 }, desktop: true, pinned: true },
  { id: "firewall", title: "Windows Firewall", icon: Shield, machines: ["server", "client"], category: "network", component: FirewallApp, defaultSize: { w: 660, h: 420 }, desktop: true },
  { id: "device-manager", title: "Device Manager", icon: Cpu, machines: ["server", "client"], category: "system", component: DeviceManagerApp, defaultSize: { w: 600, h: 420 }, desktop: true },
  { id: "services", title: "Services", icon: Cog, machines: ["server", "client"], category: "tools", component: ServicesApp, defaultSize: { w: 600, h: 420 } },
  { id: "printers", title: "Printers & Scanners", icon: Printer, machines: ["client"], category: "system", component: PrintersApp, defaultSize: { w: 600, h: 400 }, desktop: true },
];
