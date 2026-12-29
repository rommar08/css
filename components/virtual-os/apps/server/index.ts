import { LayoutGrid, Users, Globe, Network, FileCog, FolderKanban, Printer } from "lucide-react";
import type { VosAppDef } from "../../types";
import { ServerManagerApp } from "./ServerManager";
import { AducApp, DnsManagerApp, GpmcApp } from "./Directory";
import { DhcpConsoleApp, FileStorageApp, PrintManagementApp } from "./Infra";

export const SERVER_APPS: VosAppDef[] = [
  { id: "server-manager", title: "Server Manager", icon: LayoutGrid, machines: ["server"], category: "server", component: ServerManagerApp, defaultSize: { w: 760, h: 500 }, desktop: true, pinned: true },
  { id: "aduc", title: "AD Users & Computers", icon: Users, machines: ["server"], category: "server", component: AducApp, defaultSize: { w: 740, h: 480 }, desktop: true },
  { id: "dns-manager", title: "DNS Manager", icon: Globe, machines: ["server"], category: "server", component: DnsManagerApp, defaultSize: { w: 660, h: 430 }, desktop: true },
  { id: "dhcp-console", title: "DHCP Console", icon: Network, machines: ["server"], category: "server", component: DhcpConsoleApp, defaultSize: { w: 740, h: 500 }, desktop: true },
  { id: "gpmc", title: "Group Policy Mgmt", icon: FileCog, machines: ["server"], category: "server", component: GpmcApp, defaultSize: { w: 760, h: 500 }, desktop: true },
  { id: "file-storage", title: "Shares & NTFS Perms", icon: FolderKanban, machines: ["server"], category: "server", component: FileStorageApp, defaultSize: { w: 760, h: 500 }, desktop: true },
  { id: "print-management", title: "Print Management", icon: Printer, machines: ["server"], category: "server", component: PrintManagementApp, defaultSize: { w: 660, h: 430 } },
];
