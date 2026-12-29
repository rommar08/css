"use client";
import { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { PageHeader } from "@/components/layout/AppShell";
import { Badge, Button, Card, Stat, Tabs } from "@/components/ui";
import { backend } from "@/lib/supabase";
import { KNOWLEDGE_LEVELS, type AssessmentAttempt, type AssessmentLog, type Profile } from "@/lib/types";
import { SettingsTab, UsersTab } from "./UsersAndSettings";
import { ContentTab, PecLogsTab } from "./ContentAndPec";

type AdminTab = "overview" | "users" | "settings" | "cms" | "pec";

export function AdminPanel() {
  const [tab, setTab] = useState<AdminTab>("overview");
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [attempts, setAttempts] = useState<AssessmentAttempt[]>([]);
  const [logs, setLogs] = useState<AssessmentLog[]>([]);
  const [loading, setLoading] = useState(true);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [p, a, l] = await Promise.all([backend().listProfiles(), backend().listAttempts(), backend().listLogs()]);
      setProfiles(p);
      setAttempts(a);
      setLogs(l);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadAll(); }, [loadAll]);

  const trainees = profiles.filter((p) => p.role === "trainee");
  const completed = attempts.filter((a) => a.status === "completed");
  const passRate = completed.length ? Math.round((completed.filter((a) => a.passed).length / completed.length) * 100) : 0;

  return (
    <div>
      <PageHeader
        eyebrow="Assessor Console · Control Everything"
        title="TESDA CSS NC II Admin Control Panel"
        description="Manage trainee profiles & roles, assessment modes & countdown timers, dynamic router/server targets & COC 4 fault CMS, and live printable PEC logs."
        actions={
          <Button size="sm" variant="secondary" onClick={loadAll} loading={loading} className="no-print">
            <RefreshCw size={13} /> Refresh Data
          </Button>
        }
      />

      <div className="space-y-4 p-3 sm:p-5">
        <div className="no-print">
          <Tabs
            tabs={[
              { id: "overview", label: "Overview" },
              { id: "users", label: "Users, Profiles & Roles", badge: <Badge tone="accent">{profiles.length}</Badge> },
              { id: "settings", label: "Assessment & Timers" },
              { id: "cms", label: "Content & Fault CMS" },
              { id: "pec", label: "Live PEC Logs & Print/CSV", badge: <Badge tone="pass">{logs.length}</Badge> },
            ]}
            value={tab}
            onChange={setTab}
          />
        </div>

        {tab === "overview" && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Stat label="Registered Trainees" value={trainees.length} mono />
              <Stat label="Active Accounts" value={profiles.filter((p) => p.account_status === "active").length} tone="pass" mono />
              <Stat label="Total Attempts" value={attempts.length} tone="accent" mono />
              <Stat label="Competency Pass Rate" value={`${passRate}%`} tone={passRate >= 80 ? "pass" : "warn"} mono />
            </div>

            <Card title="Trainee Knowledge-Level Distribution">
              <div className="space-y-2.5 text-xs">
                {KNOWLEDGE_LEVELS.map((k) => {
                  const count = profiles.filter((p) => p.knowledge_level === k).length;
                  const pct = profiles.length ? Math.round((count / profiles.length) * 100) : 0;
                  return (
                    <div key={k}>
                      <div className="mb-1 flex justify-between"><span>{k}</span><span className="font-mono">{count} ({pct}%)</span></div>
                      <div className="h-2 overflow-hidden rounded bg-slate-100"><div className="h-full bg-accent" style={{ width: `${pct}%` }} /></div>
                    </div>
                  );
                })}
              </div>
            </Card>
          </div>
        )}

        {tab === "users" && <UsersTab profiles={profiles} attempts={attempts} onReload={loadAll} />}
        {tab === "settings" && <SettingsTab />}
        {tab === "cms" && <ContentTab />}
        {tab === "pec" && <PecLogsTab profiles={profiles} attempts={attempts} initialLogs={logs} />}
      </div>
    </div>
  );
}
