"use client";
// Admin Control Panel: Users, Profiles & Roles Management + Global Assessment & Timer Settings
import { useState } from "react";
import { Search, Shield, UserCheck, Ban, RotateCcw, Trash2, Edit3, Save } from "lucide-react";
import { backend } from "@/lib/supabase";
import { useAuth } from "@/components/auth/AuthProvider";
import { emptyDraft, ProfileFields, toProfileInput, validateProfile, type ProfileErrors } from "@/components/auth/ProfileFields";
import { KNOWLEDGE_LEVELS, type AppSettings, type AssessmentAttempt, type AssessmentMode, type CocId, type Profile } from "@/lib/types";
import { Badge, Button, Card, Input, Label, Modal, Mono, Select, Toggle } from "@/components/ui";
import { useToast } from "@/components/ui/Toast";

export function UsersTab({
  profiles,
  attempts,
  onReload,
}: {
  profiles: Profile[];
  attempts: AssessmentAttempt[];
  onReload: () => Promise<void>;
}) {
  const { session } = useAuth();
  const toast = useToast();

  const [q, setQ] = useState("");
  const [lvl, setLvl] = useState("");
  const [inst, setInst] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [ageMin, setAgeMin] = useState("");
  const [ageMax, setAgeMax] = useState("");
  const [roleFilter, setRoleFilter] = useState("");

  const [editing, setEditing] = useState<Profile | null>(null);
  const [draft, setDraft] = useState(emptyDraft());
  const [errs, setErrs] = useState<ProfileErrors>({});
  const [confirmReset, setConfirmReset] = useState<Profile | null>(null);
  const [confirmDel, setConfirmDel] = useState<Profile | null>(null);

  const filtered = profiles.filter((p) => {
    const s = q.trim().toLowerCase();
    if (s && !`${p.full_name} ${p.email ?? ""}`.toLowerCase().includes(s)) return false;
    if (lvl && p.knowledge_level !== lvl) return false;
    if (inst.trim() && !(p.institution ?? "").toLowerCase().includes(inst.trim().toLowerCase())) return false;
    if (statusFilter.trim() && !(p.trainee_status ?? "").toLowerCase().includes(statusFilter.trim().toLowerCase())) return false;
    if (roleFilter && p.role !== roleFilter) return false;
    if (ageMin && p.age < Number(ageMin)) return false;
    if (ageMax && p.age > Number(ageMax)) return false;
    return true;
  });

  const patchUser = async (id: string, patch: Partial<Profile>, msg: string) => {
    try {
      await backend().adminUpdateProfile(id, patch);
      toast({ tone: "pass", title: msg });
      await onReload();
    } catch (e) {
      toast({ tone: "fault", title: "Action failed", body: (e as Error).message });
    }
  };

  const bestFor = (uid: string, coc: CocId) => {
    const list = attempts.filter((a) => a.user_id === uid && a.coc === coc && a.score != null);
    if (!list.length) return null;
    return Math.max(...list.map((a) => Number(a.score)));
  };

  return (
    <div className="space-y-4">
      <Card title="Filter Registered Trainees & Assessors">
        <div className="grid gap-2.5 text-xs sm:grid-cols-2 lg:grid-cols-6">
          <div className="relative lg:col-span-2">
            <Search size={14} className="absolute left-2.5 top-2.5 text-muted" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search Name or Email..." className="pl-8" />
          </div>
          <Select value={lvl} onChange={(e) => setLvl(e.target.value)}>
            <option value="">All Knowledge Levels</option>
            {KNOWLEDGE_LEVELS.map((k) => <option key={k} value={k}>{k}</option>)}
          </Select>
          <Input value={inst} onChange={(e) => setInst(e.target.value)} placeholder="School / Training Center" />
          <Input value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} placeholder="Batch / Section / Status" />
          <div className="flex gap-1.5">
            <Input mono value={ageMin} onChange={(e) => setAgeMin(e.target.value.replace(/\D/g, ""))} placeholder="Min Age" />
            <Input mono value={ageMax} onChange={(e) => setAgeMax(e.target.value.replace(/\D/g, ""))} placeholder="Max Age" />
            <Select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
              <option value="">Role</option>
              <option value="trainee">Trainee</option>
              <option value="admin">Admin</option>
            </Select>
          </div>
        </div>
      </Card>

      <Card title={`Accounts (${filtered.length})`} padded={false}>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-line bg-canvas text-muted">
              <tr>
                <th className="p-3">Trainee / Email</th>
                <th className="p-3">Age · Knowledge Level</th>
                <th className="p-3">Institution · Batch</th>
                <th className="p-3">COC 1–4 Best</th>
                <th className="p-3">Mode Override</th>
                <th className="p-3">Role / Status</th>
                <th className="p-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {filtered.map((p) => {
                const isSelf = p.id === session?.userId;
                return (
                  <tr key={p.id} className="hover:bg-canvas/60">
                    <td className="p-3">
                      <div className="font-semibold text-ink">{p.full_name}</div>
                      <div className="font-mono text-[11px] text-muted">{p.email}</div>
                      {p.target_assessment_date && <div className="text-[10px] text-muted">Target: {p.target_assessment_date}</div>}
                    </td>
                    <td className="p-3">
                      <div><Mono>{p.age}</Mono> yrs</div>
                      <div className="text-muted">{p.knowledge_level}</div>
                    </td>
                    <td className="p-3">
                      <div>{p.institution || "—"}</div>
                      <div className="text-muted">{p.trainee_status || "—"}</div>
                    </td>
                    <td className="p-3 font-mono text-[11px]">
                      {([1, 2, 3, 4] as CocId[]).map((c) => {
                        const b = bestFor(p.id, c);
                        return <div key={c}>C{c}: {b === null ? "—" : `${b}%`}</div>;
                      })}
                    </td>
                    <td className="p-3">
                      <select
                        value={p.assessment_mode_override ?? ""}
                        onChange={(e) => patchUser(p.id, { assessment_mode_override: (e.target.value || null) as AssessmentMode | null }, "Updated mode override")}
                        className="h-7 rounded border border-line bg-white px-1.5 text-xs"
                      >
                        <option value="">Global Default</option>
                        <option value="practice">Practice Mode</option>
                        <option value="official">Official Assessment</option>
                      </select>
                    </td>
                    <td className="p-3">
                      <div className="flex flex-wrap gap-1">
                        <Badge tone={p.role === "admin" ? "accent" : "neutral"}>{p.role}</Badge>
                        <Badge tone={p.account_status === "active" ? "pass" : p.account_status === "suspended" ? "fault" : "warn"}>{p.account_status}</Badge>
                      </div>
                    </td>
                    <td className="p-3">
                      <div className="flex flex-wrap gap-1">
                        <Button size="sm" variant="secondary" onClick={() => { setEditing(p); setDraft(emptyDraft(p)); setErrs({}); }} title="Edit profile"><Edit3 size={12} /></Button>
                        {p.account_status !== "active" && (
                          <Button size="sm" variant="success" onClick={() => patchUser(p.id, { account_status: "active" }, "Account approved/activated")} title="Verify / Approve"><UserCheck size={12} /></Button>
                        )}
                        {!isSelf && (
                          <>
                            <Button size="sm" variant="secondary" onClick={() => patchUser(p.id, { role: p.role === "admin" ? "trainee" : "admin" }, p.role === "admin" ? "Demoted to trainee" : "Promoted to admin")} title="Toggle Admin Role"><Shield size={12} /></Button>
                            <Button size="sm" variant="secondary" onClick={() => patchUser(p.id, { account_status: p.account_status === "suspended" ? "active" : "suspended" }, p.account_status === "suspended" ? "Reactivated" : "Suspended")} title="Suspend / Activate"><Ban size={12} /></Button>
                            <Button size="sm" variant="secondary" onClick={() => setConfirmReset(p)} title="Reset Progress"><RotateCcw size={12} /></Button>
                            <Button size="sm" variant="danger" onClick={() => setConfirmDel(p)} title="Delete User"><Trash2 size={12} /></Button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Edit Profile Modal */}
      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        title={`Edit Profile — ${editing?.full_name}`}
        wide
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditing(null)}>Cancel</Button>
            <Button onClick={async () => {
              if (!editing) return;
              const er = validateProfile(draft);
              setErrs(er);
              if (Object.keys(er).length) return;
              await patchUser(editing.id, toProfileInput(draft), "Trainee profile updated");
              setEditing(null);
            }}>Save Changes</Button>
          </>
        }
      >
        <ProfileFields value={draft} onChange={setDraft} errors={errs} compact />
      </Modal>

      {/* Reset Progress Modal */}
      <Modal
        open={!!confirmReset}
        onClose={() => setConfirmReset(null)}
        title="Reset Trainee Progress?"
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmReset(null)}>Cancel</Button>
            <Button variant="danger" onClick={async () => {
              if (!confirmReset) return;
              await backend().adminResetProgress(confirmReset.id);
              toast({ tone: "pass", title: `Progress reset for ${confirmReset.full_name}` });
              setConfirmReset(null);
              await onReload();
            }}>Reset All Attempts & Virtual Lab</Button>
          </>
        }
      >
        <p className="text-sm text-muted">Deletes all COC 1–4 assessment attempts, PEC step logs, and saved Virtual Computer state for <b>{confirmReset?.full_name}</b>.</p>
      </Modal>

      {/* Delete Account Modal */}
      <Modal
        open={!!confirmDel}
        onClose={() => setConfirmDel(null)}
        title="Delete Trainee Account Permanently?"
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmDel(null)}>Cancel</Button>
            <Button variant="danger" onClick={async () => {
              if (!confirmDel) return;
              await backend().adminDeleteUser(confirmDel.id);
              toast({ tone: "pass", title: `Deleted ${confirmDel.full_name}` });
              setConfirmDel(null);
              await onReload();
            }}>Delete Account</Button>
          </>
        }
      >
        <p className="text-sm text-muted">Permanently removes <b>{confirmDel?.full_name}</b> ({confirmDel?.email}) and all associated records.</p>
      </Modal>
    </div>
  );
}

// ─── Assessment & Timer Configuration Tab ───────────────────────────────────
export function SettingsTab() {
  const { settings, refreshContent } = useAuth();
  const toast = useToast();
  const [st, setSt] = useState<AppSettings>(settings);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    try {
      await backend().saveSettings(st);
      await refreshContent();
      toast({ tone: "pass", title: "Assessment & Timer settings saved globally" });
    } catch (e) {
      toast({ tone: "fault", title: "Failed to save", body: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const COC_TITLES: Record<CocId, string> = {
    1: "COC 1 · Install & Configure Computer Systems",
    2: "COC 2 · Set-Up Computer Networks",
    3: "COC 3 · Set-Up Computer Servers",
    4: "COC 4 · Maintain & Repair Systems & Networks",
  };

  return (
    <div className="space-y-4">
      <Card title="Global Assessment Mode" subtitle="Can be overridden individually per trainee in the Users tab.">
        <div className="flex flex-wrap items-center gap-3">
          <Button variant={st.global_mode === "practice" ? "primary" : "secondary"} onClick={() => setSt({ ...st, global_mode: "practice" })}>
            Guided Practice Mode (Hints ON, Unlimited Retries)
          </Button>
          <Button variant={st.global_mode === "official" ? "danger" : "secondary"} onClick={() => setSt({ ...st, global_mode: "official" })}>
            Official Assessment Mode (Strict Timer, Hints Hidden, Final PEC)
          </Button>
        </div>
      </Card>

      <Card
        title="Per-COC Countdown Timers, Passing Score Thresholds & Module Locks"
        actions={<Button onClick={save} loading={busy}><Save size={14} /> Save Configuration</Button>}
      >
        <div className="grid gap-3 md:grid-cols-2">
          {([1, 2, 3, 4] as CocId[]).map((c) => {
            const k = `coc${c}` as const;
            return (
              <div key={c} className="space-y-3 rounded-lg border border-line bg-canvas p-3.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-ink">{COC_TITLES[c]}</span>
                  <Toggle checked={st.locked[k]} onChange={(v) => setSt({ ...st, locked: { ...st.locked, [k]: v } })} label={st.locked[k] ? "Locked" : "Unlocked"} />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label required>Countdown Timer (minutes)</Label>
                    <Input
                      mono
                      type="number"
                      min={5}
                      max={240}
                      value={st.timers[k]}
                      onChange={(e) => setSt({ ...st, timers: { ...st.timers, [k]: Math.max(5, Math.min(240, Number(e.target.value) || 30)) } })}
                    />
                  </div>
                  <div>
                    <Label required>Passing Threshold (%)</Label>
                    <Input
                      mono
                      type="number"
                      min={50}
                      max={100}
                      value={st.passing[k]}
                      onChange={(e) => setSt({ ...st, passing: { ...st.passing, [k]: Math.max(50, Math.min(100, Number(e.target.value) || 80)) } })}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
