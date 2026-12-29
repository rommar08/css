"use client";
// Admin Control Panel: Dynamic Content & Scenario CMS + Live PEC Rubric Monitor & Printable/CSV TESDA Exporter
import { useEffect, useState } from "react";
import { Plus, Edit3, RotateCcw, Trash2, Download, Printer, CheckCircle2, XCircle, Radio } from "lucide-react";
import { backend } from "@/lib/supabase";
import { useAuth } from "@/components/auth/AuthProvider";
import type { AdminScenario, AssessmentAttempt, AssessmentLog, CocId, Profile, ScenarioKind } from "@/lib/types";
import type { Coc2RouterTarget, Coc3Target, FaultDef } from "@/lib/content/defaults";
import { Badge, Button, Card, Input, Label, Modal, Mono, Select, Toggle } from "@/components/ui";
import { useToast } from "@/components/ui/Toast";

// ─── Tab 3: Dynamic Content & Scenario CMS ──────────────────────────────────
export function ContentTab() {
  const { content, refreshContent } = useAuth();
  const toast = useToast();
  const [cocFilter, setCocFilter] = useState<string>("all");
  const [kindFilter, setKindFilter] = useState<string>("all");
  const [editing, setEditing] = useState<AdminScenario | null>(null);
  const [jsonText, setJsonText] = useState("");

  const list = content.filter((c) => (cocFilter === "all" || c.coc === Number(cocFilter)) && (kindFilter === "all" || c.kind === kindFilter));

  const openEdit = (item: AdminScenario) => {
    setEditing({ ...item, config: structuredClone(item.config) });
    setJsonText(JSON.stringify(item.config, null, 2));
  };

  const openNew = (kind: ScenarioKind) => {
    const coc: CocId = kind === "fault" ? 4 : 1;
    const cfg = kind === "fault"
      ? ({ symptom: "Describe client-reported failure...", causes: ["Probable cause"], fixSteps: ["Step 1", "Step 2"], area: "network", difficulty: "Medium" } satisfies FaultDef)
      : { points: 1 };
    const blank: AdminScenario = {
      id: "new",
      coc,
      kind,
      key: kind === "fault" ? `fault.custom_${Date.now().toString(36)}` : `coc${coc}.custom_${Date.now().toString(36)}`,
      title: kind === "fault" ? "New Custom Fault Scenario" : "New Checklist Step",
      description: "",
      config: cfg as unknown as Record<string, unknown>,
      enabled: true,
      sort_order: 200,
    };
    openEdit(blank);
  };

  const saveScenario = async () => {
    if (!editing) return;
    let parsed = editing.config;
    try {
      parsed = JSON.parse(jsonText);
    } catch {
      return toast({ tone: "fault", title: "Invalid JSON in configuration payload" });
    }
    try {
      await backend().upsertScenario({
        ...(editing.id.startsWith("default:") || editing.id === "new" ? {} : { id: editing.id }),
        coc: editing.coc,
        kind: editing.kind,
        key: editing.key.trim(),
        title: editing.title.trim(),
        description: editing.description || null,
        config: parsed,
        enabled: editing.enabled,
        sort_order: Number(editing.sort_order) || 0,
      });
      await refreshContent();
      setEditing(null);
      toast({ tone: "pass", title: "CMS Scenario saved & live across all modules" });
    } catch (e) {
      toast({ tone: "fault", title: "Save failed", body: (e as Error).message });
    }
  };

  const toggleEnabled = async (c: AdminScenario) => {
    await backend().upsertScenario({
      ...(c.id.startsWith("default:") ? {} : { id: c.id }),
      coc: c.coc, kind: c.kind, key: c.key, title: c.title,
      description: c.description, config: c.config, enabled: !c.enabled, sort_order: c.sort_order,
    });
    await refreshContent();
  };

  // Structured quick-fields synced to jsonText for Router/Server targets & Faults
  const patchConfig = (mut: (cfg: Record<string, unknown>) => void) => {
    try {
      const cur = JSON.parse(jsonText);
      mut(cur);
      setJsonText(JSON.stringify(cur, null, 2));
    } catch {
      /* ignore if mid-typing raw JSON */
    }
  };

  return (
    <div className="space-y-4">
      <Card
        title="Dynamic Curriculum, Target Configurations & Fault-Injection CMS"
        subtitle="Edit required SSID, LAN subnet, AD domain, OU names, checklist rubrics, and COC 4 fault scenarios without touching code."
        actions={
          <div className="flex gap-2">
            <Button size="sm" variant="secondary" onClick={() => openNew("checklist_step")}><Plus size={13} /> Add Checklist Step</Button>
            <Button size="sm" onClick={() => openNew("fault")}><Plus size={13} /> Add COC 4 Fault</Button>
          </div>
        }
      >
        <div className="mb-3 flex flex-wrap gap-2 text-xs">
          <Select value={cocFilter} onChange={(e) => setCocFilter(e.target.value)} className="w-36">
            <option value="all">All COCs</option>
            <option value="1">COC 1</option>
            <option value="2">COC 2</option>
            <option value="3">COC 3</option>
            <option value="4">COC 4</option>
          </Select>
          <Select value={kindFilter} onChange={(e) => setKindFilter(e.target.value)} className="w-48">
            <option value="all">All Content Types</option>
            <option value="target_config">Target Configs (Router/Server)</option>
            <option value="checklist_step">PEC Checklist Steps</option>
            <option value="fault">COC 4 Fault Scenarios</option>
          </Select>
        </div>

        <div className="divide-y divide-line rounded border border-line text-xs">
          {list.map((c) => {
            const isOverride = !c.id.startsWith("default:");
            return (
              <div key={c.key} className="flex flex-wrap items-center justify-between gap-2 p-2.5 hover:bg-canvas">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge tone="accent">COC {c.coc}</Badge>
                    <Badge tone={c.kind === "target_config" ? "warn" : c.kind === "fault" ? "fault" : "neutral"}>{c.kind}</Badge>
                    <span className="font-semibold text-ink">{c.title}</span>
                    {isOverride && <Badge tone="pass">Customized</Badge>}
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] text-muted">{c.key}</div>
                </div>
                <div className="flex items-center gap-2">
                  <Toggle checked={c.enabled} onChange={() => toggleEnabled(c)} label={c.enabled ? "Enabled" : "Disabled"} />
                  <Button size="sm" variant="secondary" onClick={() => openEdit(c)}><Edit3 size={12} /> Edit</Button>
                  {isOverride && (
                    <Button
                      size="sm"
                      variant="ghost"
                      title="Revert / Delete DB row"
                      onClick={async () => {
                        await backend().deleteScenario(c.id);
                        await refreshContent();
                        toast({ tone: "info", title: "Reverted / deleted custom entry" });
                      }}
                    >
                      {c.key.includes(".custom_") ? <Trash2 size={13} className="text-fault" /> : <RotateCcw size={13} />}
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        title={`Edit CMS Item — ${editing?.key}`}
        wide
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditing(null)}>Cancel</Button>
            <Button onClick={saveScenario}>Save to CMS</Button>
          </>
        }
      >
        {editing && (
          <div className="space-y-3 text-xs">
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <Label required>COC</Label>
                <Select value={String(editing.coc)} onChange={(e) => setEditing({ ...editing, coc: Number(e.target.value) as CocId })}>
                  <option value="1">COC 1</option><option value="2">COC 2</option><option value="3">COC 3</option><option value="4">COC 4</option>
                </Select>
              </div>
              <div><Label required>Unique Key</Label><Input mono value={editing.key} disabled={editing.id !== "new"} onChange={(e) => setEditing({ ...editing, key: e.target.value })} /></div>
              <div><Label required>Sort Order</Label><Input mono type="number" value={editing.sort_order} onChange={(e) => setEditing({ ...editing, sort_order: Number(e.target.value) })} /></div>
            </div>
            <div><Label required>Title</Label><Input value={editing.title} onChange={(e) => setEditing({ ...editing, title: e.target.value })} /></div>
            <div><Label>Description / Symptom Summary</Label><Input value={editing.description ?? ""} onChange={(e) => setEditing({ ...editing, description: e.target.value })} /></div>

            {/* Structured Quick Editors for Router & Server Target Configs */}
            {editing.key === "target.coc2.router" && (() => {
              let cfg: Partial<Coc2RouterTarget> = {};
              try { cfg = JSON.parse(jsonText); } catch { /* raw */ }
              return (
                <div className="grid gap-2 rounded border border-blue-200 bg-accent-soft p-3 sm:grid-cols-3">
                  <div><Label required>Required SSID</Label><Input mono value={cfg.ssid ?? ""} onChange={(e) => patchConfig((c) => { c.ssid = e.target.value; })} /></div>
                  <div><Label required>WPA2-PSK Password</Label><Input mono value={cfg.psk ?? ""} onChange={(e) => patchConfig((c) => { c.psk = e.target.value; })} /></div>
                  <div><Label required>LAN IP</Label><Input mono value={cfg.lanIp ?? ""} onChange={(e) => patchConfig((c) => { c.lanIp = e.target.value; })} /></div>
                  <div><Label required>DHCP Pool Start</Label><Input mono value={cfg.poolStart ?? ""} onChange={(e) => patchConfig((c) => { c.poolStart = e.target.value; })} /></div>
                  <div><Label required>DHCP Pool End</Label><Input mono value={cfg.poolEnd ?? ""} onChange={(e) => patchConfig((c) => { c.poolEnd = e.target.value; })} /></div>
                  <div><Label required>Channel</Label><Input mono value={String(cfg.channel ?? 6)} onChange={(e) => patchConfig((c) => { c.channel = Number(e.target.value) || 6; })} /></div>
                </div>
              );
            })()}

            {editing.key === "target.coc3.server" && (() => {
              let cfg: Partial<Coc3Target> = {};
              try { cfg = JSON.parse(jsonText); } catch { /* raw */ }
              return (
                <div className="grid gap-2 rounded border border-blue-200 bg-accent-soft p-3 sm:grid-cols-3">
                  <div><Label required>Server Hostname</Label><Input mono value={cfg.serverHostname ?? ""} onChange={(e) => patchConfig((c) => { c.serverHostname = e.target.value; })} /></div>
                  <div><Label required>Server Static IP</Label><Input mono value={cfg.serverIp ?? ""} onChange={(e) => patchConfig((c) => { c.serverIp = e.target.value; })} /></div>
                  <div><Label required>AD Domain Name</Label><Input mono value={cfg.domain ?? ""} onChange={(e) => patchConfig((c) => { c.domain = e.target.value; })} /></div>
                  <div><Label required>NetBIOS Name</Label><Input mono value={cfg.netbios ?? ""} onChange={(e) => patchConfig((c) => { c.netbios = e.target.value; })} /></div>
                  <div><Label required>OUs (comma-separated)</Label><Input mono value={(cfg.ous ?? []).join(", ")} onChange={(e) => patchConfig((c) => { c.ous = e.target.value.split(",").map((s) => s.trim()).filter(Boolean); })} /></div>
                  <div><Label required>Share Name</Label><Input mono value={cfg.shareName ?? ""} onChange={(e) => patchConfig((c) => { c.shareName = e.target.value; })} /></div>
                </div>
              );
            })()}

            <div>
              <Label required>Structured Configuration Payload (JSON)</Label>
              <textarea
                rows={10}
                value={jsonText}
                onChange={(e) => setJsonText(e.target.value)}
                className="w-full rounded-md border border-line bg-canvas p-2.5 font-mono text-xs focus:border-accent focus:outline-none"
              />
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

// ─── Tab 4: Live PEC Monitor, Attempt Inspector & Printable/CSV TESDA Export ─
const COC_NAMES: Record<CocId, string> = {
  1: "COC 1: Install and Configure Computer Systems",
  2: "COC 2: Set-Up Computer Networks",
  3: "COC 3: Set-Up Computer Servers",
  4: "COC 4: Maintain and Repair Computer Systems and Networks",
};

export function PecLogsTab({
  profiles,
  attempts,
  initialLogs,
}: {
  profiles: Profile[];
  attempts: AssessmentAttempt[];
  initialLogs: AssessmentLog[];
}) {
  const { content, settings } = useAuth();
  const [logs, setLogs] = useState<AssessmentLog[]>(initialLogs);
  const [userFilter, setUserFilter] = useState("");
  const [cocFilter, setCocFilter] = useState<string>("");
  const [printCoc, setPrintCoc] = useState<CocId>(1);
  const [printUserId, setPrintUserId] = useState<string>(profiles[0]?.id ?? "");

  useEffect(() => { setLogs(initialLogs); }, [initialLogs]);

  useEffect(() => {
    const off = backend().subscribeLogs((l) => setLogs((prev) => [l, ...prev.filter((x) => x.id !== l.id)]));
    return off;
  }, []);

  const byUser = new Map(profiles.map((p) => [p.id, p]));
  const filteredLogs = logs.filter((l) => (!userFilter || l.user_id === userFilter) && (!cocFilter || l.coc === Number(cocFilter)));
  const filteredAttempts = attempts.filter((a) => (!userFilter || a.user_id === userFilter) && (!cocFilter || a.coc === Number(cocFilter)));

  const exportCsv = () => {
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const header = ["Timestamp", "Full Name", "Age", "Knowledge Level", "Institution", "Batch/Status", "COC", "Mode", "Step Key", "Step Label", "Result", "Points"];
    const rows = filteredLogs.map((l) => {
      const p = byUser.get(l.user_id);
      return [l.created_at, p?.full_name, p?.age, p?.knowledge_level, p?.institution, p?.trainee_status, `COC ${l.coc}`, l.mode, l.step_key, l.step_label, l.passed ? "COMPETENT/PASS" : "FAIL", l.points].map(esc).join(",");
    });
    const blob = new Blob([[header.join(","), ...rows].join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `TESDA-CSS-NCII-PEC-Logs-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Printable TESDA PEC candidate data
  const candidate = byUser.get(printUserId) ?? profiles[0];
  const rubricItems = content.filter((c) => c.coc === printCoc && c.kind === (printCoc === 4 ? "fault" : "checklist_step") && c.enabled);
  const candLogs = logs.filter((l) => l.user_id === candidate?.id && l.coc === printCoc);
  const latestByStep = new Map<string, AssessmentLog>();
  for (const l of candLogs) {
    if (!latestByStep.has(l.step_key)) latestByStep.set(l.step_key, l);
  }
  const passCount = rubricItems.filter((r) => latestByStep.get(printCoc === 4 ? `coc4.${r.key}` : r.key)?.passed).length;
  const pct = rubricItems.length ? Math.round((passCount / rubricItems.length) * 1000) / 10 : 0;
  const competent = pct >= settings.passing[`coc${printCoc}`];

  return (
    <div className="space-y-4">
      {/* Screen-only controls & live stream */}
      <div className="no-print space-y-4">
        <Card
          title="Live Rubric & Performance Evaluation Checklist (PEC) Stream"
          actions={
            <div className="flex flex-wrap gap-2">
              <Badge tone="pass"><Radio size={11} /> Realtime Connected</Badge>
              <Button size="sm" variant="secondary" onClick={exportCsv}><Download size={13} /> Export CSV</Button>
              <Button size="sm" onClick={() => window.print()}><Printer size={13} /> Print Official TESDA PEC</Button>
            </div>
          }
        >
          <div className="mb-3 flex flex-wrap gap-2 text-xs">
            <Select value={userFilter} onChange={(e) => { setUserFilter(e.target.value); if (e.target.value) setPrintUserId(e.target.value); }} className="w-64">
              <option value="">All Trainees</option>
              {profiles.map((p) => <option key={p.id} value={p.id}>{p.full_name} ({p.knowledge_level})</option>)}
            </Select>
            <Select value={cocFilter} onChange={(e) => { setCocFilter(e.target.value); if (e.target.value) setPrintCoc(Number(e.target.value) as CocId); }} className="w-40">
              <option value="">All COCs</option>
              <option value="1">COC 1</option><option value="2">COC 2</option><option value="3">COC 3</option><option value="4">COC 4</option>
            </Select>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            {/* Attempts Summary */}
            <div className="max-h-80 overflow-y-auto rounded border border-line">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-canvas text-muted">
                  <tr><th className="p-2">Trainee</th><th className="p-2">COC / Mode</th><th className="p-2">Score</th><th className="p-2">Time</th></tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {filteredAttempts.map((at) => {
                    const p = byUser.get(at.user_id);
                    return (
                      <tr key={at.id} onClick={() => { setPrintUserId(at.user_id); setPrintCoc(at.coc); }} className="cursor-pointer hover:bg-accent-soft/50">
                        <td className="p-2">
                          <div className="font-medium">{p?.full_name ?? at.user_id.slice(0, 8)}</div>
                          <div className="text-[10px] text-muted">{p?.institution || p?.knowledge_level}</div>
                        </td>
                        <td className="p-2"><Mono>COC {at.coc}</Mono> · {at.mode}</td>
                        <td className="p-2">
                          {at.score != null ? <Badge tone={at.passed ? "pass" : "fault"}>{at.score}%</Badge> : <Badge tone="warn">{at.status}</Badge>}
                        </td>
                        <td className="p-2 font-mono text-[11px] text-muted">{at.duration_seconds ? `${Math.round(at.duration_seconds / 60)}m` : "live"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Step-by-Step Live Feed */}
            <div className="max-h-80 overflow-y-auto rounded border border-line">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-canvas text-muted">
                  <tr><th className="p-2">Time</th><th className="p-2">Trainee</th><th className="p-2">PEC Step</th><th className="p-2">Result</th></tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {filteredLogs.slice(0, 80).map((l) => {
                    const p = byUser.get(l.user_id);
                    return (
                      <tr key={l.id}>
                        <td className="p-2 font-mono text-[10px] text-muted">{new Date(l.created_at).toLocaleTimeString()}</td>
                        <td className="p-2 font-medium">{p?.full_name ?? "—"}</td>
                        <td className="p-2">
                          <div><Mono className="text-accent">C{l.coc}</Mono> {l.step_label}</div>
                        </td>
                        <td className="p-2">{l.passed ? <CheckCircle2 size={14} className="text-pass" /> : <XCircle size={14} className="text-fault" />}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </Card>
      </div>

      {/* Printable Official TESDA Performance Evaluation Checklist Sheet */}
      {candidate && (
        <div className="rounded-lg border border-line bg-white p-6 text-xs text-ink elev-1">
          <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
            <span className="font-semibold text-muted">Printable TESDA Performance Evaluation Checklist Preview</span>
            <div className="flex gap-2">
              <Select value={printUserId} onChange={(e) => setPrintUserId(e.target.value)} className="w-56">
                {profiles.map((p) => <option key={p.id} value={p.id}>{p.full_name}</option>)}
              </Select>
              <Select value={String(printCoc)} onChange={(e) => setPrintCoc(Number(e.target.value) as CocId)} className="w-32">
                <option value="1">COC 1</option><option value="2">COC 2</option><option value="3">COC 3</option><option value="4">COC 4</option>
              </Select>
            </div>
          </div>

          <div className="border-b-2 border-ink pb-3 text-center">
            <div className="font-mono text-[11px] uppercase tracking-widest text-muted">Technical Education and Skills Development Authority (TESDA)</div>
            <h2 className="mt-1 text-base font-bold uppercase">Performance Evaluation Checklist (PEC)</h2>
            <div className="text-xs font-medium">Qualification: COMPUTER SYSTEMS SERVICING NC II · {COC_NAMES[printCoc]}</div>
          </div>

          <div className="my-3 grid grid-cols-2 gap-2 border-b border-line pb-3 sm:grid-cols-3">
            <div><span className="text-muted">Candidate Name:</span> <b>{candidate.full_name}</b></div>
            <div><span className="text-muted">Age:</span> <Mono>{candidate.age}</Mono></div>
            <div><span className="text-muted">Knowledge Level:</span> {candidate.knowledge_level}</div>
            <div><span className="text-muted">Institution / Center:</span> {candidate.institution || "—"}</div>
            <div><span className="text-muted">Batch / Status:</span> {candidate.trainee_status || "—"}</div>
            <div><span className="text-muted">Date Printed:</span> <Mono>{new Date().toISOString().slice(0, 10)}</Mono></div>
          </div>

          <table className="w-full border-collapse border border-slate-400 text-left">
            <thead className="bg-slate-100">
              <tr>
                <th className="border border-slate-400 p-1.5 w-10">#</th>
                <th className="border border-slate-400 p-1.5">Critical Competency / Performance Criteria</th>
                <th className="border border-slate-400 p-1.5 w-16 text-center">YES</th>
                <th className="border border-slate-400 p-1.5 w-16 text-center">NO</th>
              </tr>
            </thead>
            <tbody>
              {rubricItems.map((r, i) => {
                const key = printCoc === 4 ? `coc4.${r.key}` : r.key;
                const entry = latestByStep.get(key);
                return (
                  <tr key={r.key}>
                    <td className="border border-slate-400 p-1.5 font-mono">{i + 1}</td>
                    <td className="border border-slate-400 p-1.5">{printCoc === 4 ? `Diagnose & repair: ${r.title}` : r.title}</td>
                    <td className="border border-slate-400 p-1.5 text-center font-bold">{entry?.passed === true ? "✓" : ""}</td>
                    <td className="border border-slate-400 p-1.5 text-center font-bold">{entry?.passed === false ? "✗" : ""}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-3">
            <div>
              Score: <Mono className="font-bold">{passCount}/{rubricItems.length} ({pct}%)</Mono> · Passing Threshold: <Mono>{settings.passing[`coc${printCoc}`]}%</Mono>
            </div>
            <div className="text-sm font-bold">
              ASSESSMENT RECOMMENDATION: <span className={competent ? "text-pass" : "text-fault"}>{competent ? "COMPETENT" : "NOT YET COMPETENT"}</span>
            </div>
          </div>

          <div className="mt-10 grid grid-cols-2 gap-10 pt-4 text-center">
            <div className="border-t border-ink pt-1">Candidate&apos;s Signature Over Printed Name</div>
            <div className="border-t border-ink pt-1">Accredited TESDA Competency Assessor</div>
          </div>
        </div>
      )}
    </div>
  );
}
