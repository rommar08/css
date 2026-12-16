// Power-On Self-Test + boot simulation used by COC 1 (first boot) and COC 4 (faults).
import type { BiosState, DiskState, HardwareState, UsbMedia } from "./types";

export type BootStage =
  | "no-power" // front panel PWR_SW not connected / ATX 24-pin missing
  | "no-display-beep" // RAM unseated / dusty slot → continuous beeps
  | "no-post-shutdown" // fans spin, no POST / immediate shutdown (CPU power / cooler)
  | "cmos-error" // CMOS checksum error + wrong date/time
  | "no-bootable" // No bootable device / OS not found
  | "usb-installer" // boots Windows Setup from USB
  | "os"; // boots installed OS

export interface BootResult {
  stage: BootStage;
  title: string;
  screen: string[]; // monospace lines to render on the virtual monitor
  beep: string | null; // e.g. "1 long, 2 short" / "continuous"
  fansSpin: boolean;
}

export function usbMatchesFirmware(usb: UsbMedia, bios: BiosState): boolean {
  if (!usb.created || !usb.scheme || !usb.target) return false;
  if (bios.bootMode === "UEFI") return usb.scheme === "GPT" && usb.target === "UEFI (non CSM)" && usb.fileSystem !== null;
  return usb.scheme === "MBR" && usb.target === "BIOS or UEFI-CSM";
}

export function simulateBoot(hw: HardwareState, bios: BiosState, usb: UsbMedia, disk: DiskState, opts: { usbInserted?: boolean } = {}): BootResult {
  const fp = hw.frontPanel;
  if (!hw.atx24 || fp.PWR_SW !== "PWR_SW")
    return { stage: "no-power", title: "No power", screen: ["(Monitor: No Signal)"], beep: null, fansSpin: false };

  if (!hw.cpu8pin || !hw.cpu || !hw.heatsink || !hw.thermalPaste || !hw.cpuAligned)
    return {
      stage: "no-post-shutdown",
      title: "Fans spin — no POST",
      screen: ["(Monitor: No Signal)", "", "CPU fan spins for ~3 seconds, then the system powers off."],
      beep: null,
      fansSpin: true,
    };

  const seated = hw.ram.map((r, i) => r && hw.ramSeated[i]);
  if (!seated.some(Boolean) || hw.ram.some((r, i) => r && !hw.ramSeated[i]) || hw.dimmDusty)
    return {
      stage: "no-display-beep",
      title: "No display — continuous beeping",
      screen: ["(Monitor: No Signal)"],
      beep: "Continuous long beeps (AMI: memory error)",
      fansSpin: true,
    };

  const cmosBad = !hw.cmosBattery || hw.cmosVoltage < 2.5;
  if (cmosBad && !bios.saved)
    return {
      stage: "cmos-error",
      title: "CMOS Checksum Error",
      screen: [
        "American Megatrends Inc.",
        "",
        "CMOS Checksum Bad",
        "CMOS Date/Time Not Set",
        "System date: 01/01/2009  00:00:12",
        "",
        "Press F1 to Run SETUP",
        "Press F2 to load default values and continue",
      ],
      beep: "1 short",
      fansSpin: true,
    };

  const order = bios.bootOrder;
  const storageOk = hw.sataData && hw.sataPower && hw.storageMounted;
  for (const dev of order) {
    if (dev === "USB" && opts.usbInserted && usbMatchesFirmware(usb, bios))
      return {
        stage: "usb-installer",
        title: "Booting from USB",
        screen: ["Loading files...", "Windows Setup"],
        beep: "1 short",
        fansSpin: true,
      };
    if (dev === "SSD" && storageOk && disk.osInstalled) {
      const styleOk = bios.bootMode === "UEFI" ? disk.style === "GPT" : disk.style === "MBR";
      if (styleOk)
        return { stage: "os", title: `Booting ${disk.osInstalled}`, screen: [disk.osInstalled, "Starting Windows..."], beep: "1 short", fansSpin: true };
    }
  }
  return {
    stage: "no-bootable",
    title: "No bootable device",
    screen:
      bios.bootMode === "Legacy"
        ? ["Reboot and Select proper Boot device", "or Insert Boot Media in selected Boot device and press a key_"]
        : ["No bootable device -- insert boot disk and press any key", "", "Operating System not found"],
    beep: "1 short",
    fansSpin: true,
  };
}
