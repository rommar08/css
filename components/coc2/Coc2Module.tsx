"use client";
import { useState } from "react";
import { PageHeader } from "@/components/layout/AppShell";
import { AssessmentBar } from "@/components/ui/AssessmentBar";
import { Hint } from "@/components/ui/Hint";
import { Tabs } from "@/components/ui";
import { useAssessment } from "@/lib/assessment";
import { CrimpStation, LanTesterStation, PunchDownStation } from "./CablingLabs";
import { ClientNetStation, RouterStation } from "./RouterClientLabs";

type Tab = "crimp" | "punch" | "tester" | "router" | "client";

export function Coc2Module() {
  const a = useAssessment(2);
  const [tab, setTab] = useState<Tab>("crimp");

  return (
    <div>
      <PageHeader
        eyebrow="COC 2 · Set-Up Computer Networks"
        title="UTP T568A/B Crimping, Patch Panel Punch-Down, LAN Tester, Wireless Router & Client Sharing"
        description="Terminate Straight-Through & Crossover cables, punch down 110 blocks & modular jacks, verify continuity on the LAN tester, and configure wireless router + client IPv4 sharing."
      />
      <div className="space-y-4 p-3 sm:p-5">
        <AssessmentBar a={a} coc={2} title="Set-Up Computer Networks" />
        {!a.locked && (
          <>
            <Tabs
              tabs={[
                { id: "crimp", label: "1. RJ45 Crimping (T568A/B)" },
                { id: "punch", label: "2. Patch Panel & I/O Jack" },
                { id: "tester", label: "3. LAN Cable Tester" },
                { id: "router", label: "4. Wireless Router Admin" },
                { id: "client", label: "5. Client IPv4 & Sharing" },
              ]}
              value={tab}
              onChange={setTab}
            />

            {tab === "crimp" && (
              <>
                <Hint official={a.mode === "official"} concise="Straight-Through = T568B on both ends; Crossover = T568A on End A and T568B on End B. Crimp both ends then test." detailed={<p>Arrange Pin 1→8 in <b>T568B</b> (<span className="font-mono">W/O, O, W/G, Bl, W/Bl, G, W/Br, Br</span>) on both ends for Straight-Through, or T568A on End A (<span className="font-mono">W/G, G, W/O, Bl, W/Bl, O, W/Br, Br</span>) and T568B on End B for Crossover.</p>} />
                <CrimpStation a={a} onTest={() => setTab("tester")} />
              </>
            )}
            {tab === "punch" && (
              <>
                <Hint official={a.mode === "official"} concise="Seat T568B conductors into IDC 1–8 and ensure the 110 impact tool CUT SIDE faces OUTWARD." />
                <PunchDownStation a={a} />
              </>
            )}
            {tab === "tester" && (
              <>
                <Hint official={a.mode === "official"} concise="Straight-Through lights 1→8 in order on Master & Remote; Crossover swaps 1↔3 and 2↔6." />
                <LanTesterStation a={a} />
              </>
            )}
            {tab === "router" && (
              <>
                <Hint official={a.mode === "official"} concise="Log in to 192.168.0.1 (admin), match WAN, LAN IP/Mask, DHCP Pool, SSID + WPA2-PSK + Channel, and MAC Allow list from the Job Sheet." />
                <RouterStation a={a} />
              </>
            )}
            {tab === "client" && (
              <>
                <Hint official={a.mode === "official"} concise="Assign static IPv4 outside the DHCP pool, set Private profile, enable Network Discovery + File & Printer Sharing, and share the target folder." />
                <ClientNetStation a={a} />
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
