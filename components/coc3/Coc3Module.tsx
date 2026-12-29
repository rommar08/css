"use client";
import { useState } from "react";
import { CheckCircle2, XCircle, ClipboardCheck } from "lucide-react";
import { PageHeader } from "@/components/layout/AppShell";
import { AssessmentBar } from "@/components/ui/AssessmentBar";
import { Hint } from "@/components/ui/Hint";
import { Badge, Button, Card, Mono, Tabs } from "@/components/ui";
import { useToast } from "@/components/ui/Toast";
import { useAssessment } from "@/lib/assessment";
import { useChecklist, useCoc3Target } from "@/lib/content/hooks";
import { useLab } from "@/lib/store/lab";
import { VirtualComputer } from "@/components/virtual-os/VirtualComputer";
import { evaluateCoc3 } from "./evaluate";

export function Coc3Module() {
  const a = useAssessment(3);
  const steps = useChecklist(3);
  const target = useCoc3Target();
  const lab = useLab();
  const toast = useToast();
  const [mobileView, setMobileView] = useState<"vm" | "tasks">("vm");

  const evals = evaluateCoc3(lab, target);

  const recordAll = async () => {
    let passCount = 0;
    for (const st of steps) {
      const ev = evals[st.key];
      const ok = ev ? ev.passed : false;
      if (ok) passCount++;
      await a.logStep(st.key, ok, { detail: ev?.detail });
    }
    toast({
      tone: passCount === steps.length ? "pass" : "info",
      title: `Recorded ${passCount}/${steps.length} COC 3 PEC steps`,
      body: "Inspect individual ticks in the checklist.",
    });
  };

  return (
    <div>
      <PageHeader
        eyebrow="COC 3 · Set-Up Computer Servers"
        title="Windows Server Domain Controller, AD DS, DHCP, DNS & Folder Redirection"
        description="Configure SRV-DC01 as a Domain Controller, create OUs/users/scopes/shares/GPOs, then switch to PC-CLIENT01 to join the domain and verify folder redirection."
      />
      <div className="space-y-4 p-3 sm:p-5">
        <AssessmentBar a={a} coc={3} title="Set-Up Computer Servers" />
        {!a.locked && (
          <>
            <Hint
              official={a.mode === "official"}
              concise={`Pre-config ${target.serverHostname} (${target.serverIp}/24) + Firewall/RDP → Install AD DS, DNS, DHCP, Print, File → Promote to ${target.domain} → Create OUs (${target.ous.join(", ")}) & users → Authorize/activate DHCP scope → Create ${target.shareName} share + GPMC Folder Redirection → gpupdate /force → Join client & sign in as ${target.users[0]?.username}.`}
              detailed={
                <ol className="space-y-1">
                  <li>On <b>Server</b>: open <b>System Properties</b> to rename to <Mono>{target.serverHostname}</Mono> and enable Remote Desktop, set static IP <Mono>{target.serverIp}</Mono> in <b>Network & IPv4</b>, allow ICMP & SMB in <b>Windows Firewall</b>, then Restart.</li>
                  <li>In <b>Server Manager</b>: click <i>Add Roles and Features</i> → select AD DS, DNS, DHCP, Print, File & Storage → Install → click the yellow flag <i>Promote this server to a domain controller</i> (<Mono>{target.domain}</Mono>).</li>
                  <li>Open <b>AD Users & Computers</b>: create OUs <Mono>{target.ous.join(", ")}</Mono> and users ({target.users.map((u) => `${u.username} in ${u.ou}`).join("; ")}).</li>
                  <li>Open <b>DHCP Console</b>: Authorize server and create active scope <Mono>{target.scope.start}–{target.scope.end}</Mono> with exclusion <Mono>{target.scope.exclusionStart}–{target.scope.exclusionEnd}</Mono>.</li>
                  <li>Open <b>Shares & NTFS Perms</b>: create share <Mono>{target.shareName}</Mono> granting Domain Users Change + Modify. In <b>Group Policy Mgmt</b>, create GPO <Mono>{target.redirectGpo}</Mono> linked to <Mono>{target.redirectOu}</Mono>, redirect Desktop & Documents, and run <Mono>gpupdate /force</Mono> in CMD.</li>
                  <li>Switch to <b>Client</b>: point DNS to <Mono>{target.serverIp}</Mono> (or use DHCP), join <Mono>{target.domain}</Mono> in System Properties, Restart, click <b>Switch User</b> to log in as <Mono>{target.netbios}\{target.users[0]?.username}</Mono>, and verify Desktop/Documents in File Explorer.</li>
                </ol>
              }
            />

            <div className="lg:hidden">
              <Tabs
                tabs={[
                  { id: "vm", label: "Virtual Computer" },
                  { id: "tasks", label: "Job Sheet & PEC Checklist", badge: <Badge tone="accent">{Object.values(evals).filter((e) => e.passed).length}/{steps.length}</Badge> },
                ]}
                value={mobileView}
                onChange={setMobileView}
              />
            </div>

            <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
              <div className={mobileView === "tasks" ? "hidden lg:block" : ""}>
                <VirtualComputer initialMachine="server" height="700px" />
              </div>

              <div className={mobileView === "vm" ? "hidden space-y-3 lg:block" : "space-y-3"}>
                <Card title="Assessor Job Sheet (Target Config)" subtitle="Configured dynamically via Admin CMS">
                  <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs">
                    <span className="text-muted">Server Host / IP</span><Mono>{target.serverHostname} · {target.serverIp}</Mono>
                    <span className="text-muted">Mask / Gateway</span><Mono>{target.serverMask} · {target.serverGateway}</Mono>
                    <span className="text-muted">AD Domain</span><Mono>{target.domain} ({target.netbios})</Mono>
                    <span className="text-muted">Target OUs</span><Mono>{target.ous.join(", ")}</Mono>
                    <span className="text-muted">Domain Users</span><Mono>{target.users.map((u) => `${u.username}(${u.ou})`).join(", ")}</Mono>
                    <span className="text-muted">DHCP Pool</span><Mono>{target.scope.start}–{target.scope.end}</Mono>
                    <span className="text-muted">Exclusions</span><Mono>{target.scope.exclusionStart}–{target.scope.exclusionEnd}</Mono>
                    <span className="text-muted">Folder Share</span><Mono>\\{target.serverHostname}\{target.shareName}</Mono>
                    <span className="text-muted">Redirect OU</span><Mono>{target.redirectOu}</Mono>
                  </div>
                </Card>

                <Card
                  title="Live Server & Client Verification"
                  actions={<Button size="sm" onClick={recordAll}><ClipboardCheck size={14} /> Check & Record PEC</Button>}
                >
                  <ul className="max-h-[430px] divide-y divide-line overflow-y-auto text-xs">
                    {steps.map((st) => {
                      const ev = evals[st.key];
                      const recorded = a.results[st.key];
                      const ok = a.mode === "official" && recorded ? recorded.passed : ev?.passed;
                      return (
                        <li key={st.key} className="flex items-start gap-2 py-2">
                          {ok ? <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-pass" /> : <XCircle size={15} className="mt-0.5 shrink-0 text-slate-300" />}
                          <div className="min-w-0 flex-1">
                            <div className="font-medium text-ink">{st.title}</div>
                            {ev && <div className="font-mono text-[11px] text-muted">{ev.detail}</div>}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </Card>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
