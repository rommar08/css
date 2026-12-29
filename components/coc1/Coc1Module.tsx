"use client";
import { useState } from "react";
import { PageHeader } from "@/components/layout/AppShell";
import { AssessmentBar } from "@/components/ui/AssessmentBar";
import { Hint } from "@/components/ui/Hint";
import { Tabs } from "@/components/ui";
import { useAssessment } from "@/lib/assessment";
import { AssemblyStation, OhsStation } from "./HardwareBench";
import { BiosStation, DriversStation, OsInstallStation, RufusStation } from "./FirmwareOsStations";

type Station = "ohs" | "assembly" | "rufus" | "bios" | "os" | "drivers";

export function Coc1Module() {
  const a = useAssessment(1);
  const [tab, setTab] = useState<Station>("ohs");

  return (
    <div>
      <PageHeader
        eyebrow="COC 1 · Install and Configure Computer Systems"
        title="OHS, PC Hardware Assembly, Rufus USB, BIOS/UEFI, OS Partitioning & Drivers"
        description="Complete all six practical workbench stations. Every component placement supports mouse drag-and-drop and touchscreen tap-to-place."
      />
      <div className="space-y-4 p-3 sm:p-5">
        <AssessmentBar a={a} coc={1} title="Install and Configure Computer Systems" />
        {!a.locked && (
          <>
            <Tabs
              tabs={[
                { id: "ohs", label: "1. OHS & Tools" },
                { id: "assembly", label: "2. Assembly & Disassembly" },
                { id: "rufus", label: "3. Bootable USB (Rufus)" },
                { id: "bios", label: "4. BIOS / UEFI Setup" },
                { id: "os", label: "5. OS & Partitioning" },
                { id: "drivers", label: "6. Drivers & Software" },
              ]}
              value={tab}
              onChange={setTab}
            />

            {tab === "ohs" && (
              <>
                <Hint official={a.mode === "official"} concise="Select ESD wrist strap + 5 standard CSS tools, clip strap to chassis, avoid magnets/wet cloths." detailed={<ol><li>Place the <b>Anti-Static Wrist Strap</b>, Phillips screwdriver, thermal paste, multimeter, LAN tester, and crimping tool in your tray.</li><li>Click <b>Clip to Chassis</b> to ground yourself before touching components.</li></ol>} />
                <OhsStation a={a} onNext={() => setTab("assembly")} />
              </>
            )}
            {tab === "assembly" && (
              <>
                <Hint official={a.mode === "official"} concise="Rotate CPU to 0° ▲ → thermal paste → cooler → RAM in A2 & B2 → CR2032, GPU, SSD, 24-pin, 8-pin EPS, SATA, and exact F_PANEL pinouts." detailed={<ol><li>Rotate the CPU to <b>0°</b> so the golden triangle matches the socket, then place CPU → Thermal Paste → Heatsink/Fan.</li><li>Install RAM sticks in <b>A2* and B2*</b> for dual-channel, install CR2032, GPU, SSD, 24-pin ATX, 8-pin CPU power, SATA cables, and match each <b>F_PANEL</b> lead (<span className="font-mono">PWR_SW, RESET_SW, HDD_LED, POWER_LED+/-</span>).</li><li>Switch to <b>Disassembly Drill</b> to practice safe reverse-order removal.</li></ol>} />
                <AssemblyStation a={a} />
              </>
            )}
            {tab === "rufus" && (
              <>
                <Hint official={a.mode === "official"} concise="Match Rufus Partition Scheme to BIOS Boot Mode: GPT + UEFI (non CSM) for UEFI, MBR + BIOS for Legacy." detailed={<p>Select your Windows ISO, choose <b>GPT</b> if BIOS Boot Mode is <b>UEFI</b> (or <b>MBR</b> for Legacy), and click <b>START</b>.</p>} />
                <RufusStation a={a} />
              </>
            )}
            {tab === "bios" && (
              <>
                <Hint official={a.mode === "official"} concise="Advanced → SATA Mode = AHCI; Boot → Boot Option #1 = USB; Save & Exit (F10)." detailed={<ol><li>In <b>Advanced</b>, set SATA Mode Selection to <b>AHCI</b>.</li><li>In <b>Boot</b>, move <b>USB</b> to Boot Option #1.</li><li>Press <b>F10</b> (or tap Save & Exit).</li></ol>} />
                <BiosStation a={a} />
              </>
            )}
            {tab === "os" && (
              <>
                <Hint official={a.mode === "official"} concise="Create Primary C: (auto-creates System Reserved) + Data D:, format both NTFS, and install OS onto C:." detailed={<ol><li>Enter ~200 GB and click <b>New</b> (creates System Reserved + Primary C:).</li><li>Click <b>New</b> again for remaining space to create Data (D:).</li><li>Click <b>Format NTFS</b> on both C: and D:, then click <b>Install Windows</b>.</li></ol>} />
                <OsInstallStation a={a} />
              </>
            )}
            {tab === "drivers" && (
              <>
                <Hint official={a.mode === "official"} concise="Install Chipset, Display, Network, and Audio drivers in Device Manager, plus 7-Zip, Acrobat, Antivirus, and Office (avoid cracked software)." />
                <DriversStation a={a} />
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
