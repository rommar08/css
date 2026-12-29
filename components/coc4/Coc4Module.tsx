"use client";
import { useState } from "react";
import { Search, AlertOctagon, CheckCircle2, Shuffle, Wrench, BookOpen } from "lucide-react";
import { PageHeader } from "@/components/layout/AppShell";
import { AssessmentBar } from "@/components/ui/AssessmentBar";
import { Hint } from "@/components/ui/Hint";
import { Badge, Button, Card, Input, Mono, Select, Tabs } from "@/components/ui";
import { useToast } from "@/components/ui/Toast";
import { useAssessment } from "@/lib/assessment";
import { useCoc3Target, useFaults } from "@/lib/content/hooks";
import { useLab } from "@/lib/store/lab";
import { VirtualComputer } from "@/components/virtual-os/VirtualComputer";
import { injectFault, verifyFaultFixed, workspaceForFault } from "./baseline";
import { CableRepairWorkspace, HardwareRepairBench } from "./FaultWorkspaces";

export function Coc4Module() {
  const a = useAssessment(4);
  const faults = useFaults();
  const target = useCoc3Target();
  const lab = useLab();
  const toast = useToast();

  const [tab, setTab] = useState<"lab" | "guide">("lab");
  const [activeKey, setActiveKey] = useState<string>(lab.activeFaults[0] ?? faults[0]?.key ?? "fault.apipa");
  const [search, setSearch] = useState("");
  const [areaFilter, setAreaFilter] = useState("all");
  const [checkedSteps, setCheckedSteps] = useState<Record<string, boolean>>({});

  const activeFault = faults.find((f) => f.key === activeKey) ?? faults[0];

  const loadScenario = (key: string) => {
    setActiveKey(key);
    lab.update((d) => injectFault(d, key, target));
    setTab("lab");
    toast({ tone: "warn", title: "Fault Injected into Live Simulator", body: "Diagnose the symptom and repair the system." });
  };

  const verifyFix = () => {
    if (!activeFault) return;
    const res = verifyFaultFixed(lab, activeFault.key, target);
    a.logStep(`coc4.${activeFault.key}`, res.fixed, { reason: res.reason });
    if (res.fixed) {
      lab.update((d) => { d.activeFaults = d.activeFaults.filter((k) => k !== activeFault.key); });
      toast({ tone: "pass", title: `Resolved: ${activeFault.title}`, body: res.reason });
    } else {
      toast({ tone: "fault", title: "Fault Not Yet Resolved", body: res.reason });
    }
  };

  const filteredGuide = faults.filter((f) => {
    if (areaFilter !== "all" && f.def.area !== areaFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return f.title.toLowerCase().includes(q) || f.def.symptom.toLowerCase().includes(q) || f.def.causes.some((c) => c.toLowerCase().includes(q)) || f.def.fixSteps.some((s) => s.toLowerCase().includes(q));
  });

  const ws = activeFault ? workspaceForFault(activeFault.key, activeFault.def.area) : "vm";

  return (
    <div>
      <PageHeader
        eyebrow="COC 4 · Maintain and Repair Computer Systems and Networks"
        title="Real-Life Assessment Fault-Injection Lab & Step-by-Step Fix Library"
        description="Practice diagnosing and repairing all 10 high-frequency TESDA CSS NC II assessment failures across hardware POST, BIOS/CMOS, drivers, RJ45 cabling, DHCP APIPA, DNS, firewall RTO, and NTFS/Share folder redirection."
      />
      <div className="space-y-4 p-3 sm:p-5">
        <AssessmentBar a={a} coc={4} title="Maintain and Repair Computer Systems and Networks" />
        {!a.locked && (
          <>
            <Tabs
              tabs={[
                { id: "lab", label: "Hands-On Fault-Injection Lab", badge: <Badge tone="accent">{faults.length} Scenarios</Badge> },
                { id: "guide", label: "Real-Life Troubleshooting & Fix Guide" },
              ]}
              value={tab}
              onChange={setTab}
            />

            {tab === "lab" && activeFault && (
              <div className="space-y-4">
                <Card
                  title="Fault Scenario Selector & Trouble Ticket"
                  actions={
                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          const pick = faults[Math.floor(Math.random() * faults.length)];
                          if (pick) loadScenario(pick.key);
                        }}
                      >
                        <Shuffle size={13} /> Random Exam Fault
                      </Button>
                      <Button size="sm" variant="secondary" onClick={() => loadScenario(activeFault.key)}>
                        <Wrench size={13} /> Inject / Reset Fault
                      </Button>
                      <Button size="sm" onClick={verifyFix}>
                        <CheckCircle2 size={14} /> Verify Fix & Record PEC
                      </Button>
                    </div>
                  }
                >
                  <div className="grid gap-3 md:grid-cols-[280px_1fr]">
                    <div className="space-y-1.5">
                      {faults.map((f, idx) => {
                        const res = a.results[`coc4.${f.key}`];
                        return (
                          <button
                            key={f.key}
                            onClick={() => loadScenario(f.key)}
                            className={`flex w-full items-center justify-between rounded border px-2.5 py-1.5 text-left text-xs transition-colors ${f.key === activeFault.key ? "border-accent bg-accent-soft font-semibold text-accent" : "border-line bg-white hover:bg-canvas"}`}
                          >
                            <span className="truncate">{idx + 1}. {f.title}</span>
                            {res && <Badge tone={res.passed ? "pass" : "fault"}>{res.passed ? "PASS" : "FAIL"}</Badge>}
                          </button>
                        );
                      })}
                    </div>

                    <div className="space-y-3 rounded-lg border border-red-200 bg-fault-soft/50 p-3.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                          <AlertOctagon size={16} className="text-fault" />
                          Ticket #{activeFault.sort_order.toString().padStart(2, "0")}: {a.mode === "official" ? "Reported System / Network Failure" : activeFault.title}
                        </div>
                        <div className="flex gap-1.5">
                          <Badge tone="neutral">{activeFault.def.area.toUpperCase()}</Badge>
                          <Badge tone={activeFault.def.difficulty === "Hard" ? "fault" : activeFault.def.difficulty === "Medium" ? "warn" : "pass"}>{activeFault.def.difficulty}</Badge>
                        </div>
                      </div>
                      <p className="text-ink"><b>Reported Symptom:</b> {activeFault.def.symptom}</p>

                      <Hint
                        official={a.mode === "official"}
                        title="Diagnostic Hint"
                        concise={`Probable cause: ${activeFault.def.causes.join(" / ")}.`}
                        detailed={
                          <div>
                            <div className="font-semibold">Probable Causes: {activeFault.def.causes.join("; ")}</div>
                            <ol className="mt-1 space-y-0.5">{activeFault.def.fixSteps.map((s) => <li key={s}>{s}</li>)}</ol>
                          </div>
                        }
                      />
                    </div>
                  </div>
                </Card>

                {/* Active Repair Workspace */}
                {ws === "bench" && <HardwareRepairBench />}
                {ws === "cable" && <CableRepairWorkspace />}
                {ws === "vm" && <VirtualComputer initialMachine="client" height="640px" />}
              </div>
            )}

            {tab === "guide" && (
              <div className="space-y-4">
                <div className="flex flex-wrap gap-2">
                  <div className="relative min-w-[220px] flex-1">
                    <Search size={14} className="absolute left-3 top-2.5 text-muted" />
                    <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search symptoms, beep codes, APIPA, DNS, RTO, NTFS..." className="pl-8" />
                  </div>
                  <Select value={areaFilter} onChange={(e) => setAreaFilter(e.target.value)} className="w-44">
                    <option value="all">All Areas</option>
                    <option value="hardware">Hardware POST</option>
                    <option value="boot">BIOS / Boot</option>
                    <option value="driver">Device Drivers</option>
                    <option value="cabling">RJ45 Cabling</option>
                    <option value="network">TCP/IP & DNS/DHCP</option>
                    <option value="server">Server Shares & GPO</option>
                  </Select>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  {filteredGuide.map((f, i) => (
                    <Card
                      key={f.key}
                      title={`${i + 1}. ${f.title}`}
                      subtitle={<Mono>{f.def.area.toUpperCase()} · {f.def.difficulty}</Mono>}
                      actions={<Button size="sm" variant="secondary" onClick={() => loadScenario(f.key)}><BookOpen size={13} /> Practice Fault</Button>}
                    >
                      <div className="space-y-2.5 text-xs">
                        <div className="rounded border border-red-200 bg-fault-soft p-2 text-red-900"><b>Symptom:</b> {f.def.symptom}</div>
                        <div>
                          <div className="font-semibold text-ink">Root Causes:</div>
                          <ul className="ml-4 list-disc text-muted">{f.def.causes.map((c) => <li key={c}>{c}</li>)}</ul>
                        </div>
                        <div>
                          <div className="font-semibold text-ink">Step-by-Step Resolution Checklist:</div>
                          <ul className="mt-1 space-y-1">
                            {f.def.fixSteps.map((st, idx) => {
                              const ck = `${f.key}:${idx}`;
                              return (
                                <li key={ck} className="flex items-start gap-2">
                                  <input type="checkbox" checked={!!checkedSteps[ck]} onChange={(e) => setCheckedSteps({ ...checkedSteps, [ck]: e.target.checked })} className="mt-0.5 accent-[#2563EB]" />
                                  <span className={checkedSteps[ck] ? "line-through text-muted" : ""}>{st}</span>
                                </li>
                              );
                            })}
                          </ul>
                        </div>
                      </div>
                    </Card>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
