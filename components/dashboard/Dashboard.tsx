"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Lock, Monitor, ArrowRight } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { PageHeader } from "@/components/layout/AppShell";
import { Badge, Card, Mono, Stat } from "@/components/ui";
import { backend } from "@/lib/supabase";
import { useLab } from "@/lib/store/lab";
import { effectiveIp } from "@/lib/sim/net";
import type { AssessmentAttempt } from "@/lib/types";
import { COCS } from "./Landing";

export function Dashboard() {
  const { profile, settings, isAdmin, hintLevel } = useAuth();
  const [attempts, setAttempts] = useState<AssessmentAttempt[]>([]);
  const lab = useLab();
  useEffect(() => {
    if (profile) backend().listAttempts({ userId: profile.id }).then(setAttempts).catch(() => {});
  }, [profile]);

  const best = (coc: number) => attempts.filter((a) => a.coc === coc && a.score != null).reduce<number | null>((m, a) => Math.max(m ?? 0, Number(a.score)), null);
  const days = profile?.target_assessment_date ? Math.ceil((Date.parse(profile.target_assessment_date) - Date.now()) / 86400000) : null;
  const srv = effectiveIp(lab, "server");
  const cli = effectiveIp(lab, "client");

  return (
    <div>
      <PageHeader eyebrow="Dashboard" title={`Welcome, ${profile?.first_name ?? "Trainee"}`} description={<>{profile?.knowledge_level} · {profile?.institution ?? "No institution set"}{profile?.trainee_status ? ` · ${profile.trainee_status}` : ""}</>} actions={<Badge tone={settings.global_mode === "official" ? "fault" : "accent"}>{(profile?.assessment_mode_override ?? settings.global_mode) === "official" ? "Official Assessment Mode" : "Practice Mode"}</Badge>} />
      <div className="space-y-4 p-4 sm:p-6">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Attempts" value={attempts.length} mono />
          <Stat label="Passed" value={attempts.filter((a) => a.passed).length} tone="pass" mono />
          <Stat label="Hint level" value={hintLevel === "detailed" ? "Detailed" : "Concise"} tone="accent" />
          <Stat label="Assessment in" value={days === null ? "—" : `${days} days`} tone={days !== null && days < 14 ? "warn" : undefined} mono />
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          {COCS.map((c) => {
            const locked = settings.locked[`coc${c.n}` as "coc1"] && !isAdmin;
            const b = best(c.n);
            const pass = settings.passing[`coc${c.n}` as "coc1"];
            return (
              <Link key={c.n} href={c.href} className="group rounded-lg border border-line bg-white p-4 transition-colors hover:border-accent elev-1">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="grid h-10 w-10 place-items-center rounded-md border border-line bg-canvas text-accent"><c.icon size={18} /></div>
                    <div>
                      <div className="font-mono text-xs text-accent">COC {c.n} · {settings.timers[`coc${c.n}` as "coc1"]}m</div>
                      <div className="text-sm font-semibold">{c.title}</div>
                    </div>
                  </div>
                  {locked ? <Lock size={16} className="text-warn" /> : <ArrowRight size={16} className="text-muted group-hover:text-accent" />}
                </div>
                <div className="mt-3 h-1.5 overflow-hidden rounded bg-slate-100"><div className={`h-full ${b !== null && b >= pass ? "bg-pass" : "bg-accent"}`} style={{ width: `${b ?? 0}%` }} /></div>
                <div className="mt-1.5 flex justify-between text-[11px] text-muted"><span>Best score {b === null ? "—" : `${b}%`}</span><span>Pass ≥ {pass}%</span></div>
              </Link>
            );
          })}
        </div>
        <Card title="Virtual Computer status" actions={<Link href="/virtual-computer" className="inline-flex items-center gap-1 text-xs font-medium text-accent"><Monitor size={14} /> Open</Link>}>
          <div className="grid gap-3 text-sm sm:grid-cols-2">
            {[["server", lab.machines.server.hostname, srv], ["client", lab.machines.client.hostname, cli]].map(([k, h, e]) => {
              const eff = e as typeof srv;
              return (
                <div key={k as string} className="flex items-center justify-between rounded-md border border-line p-3">
                  <div><div className="font-mono text-sm font-semibold">{h as string}</div><div className="text-xs text-muted">{lab.machines[k as "server"].domain ?? "WORKGROUP"}</div></div>
                  <Mono className={eff.source === "apipa" ? "text-warn" : eff.state !== "connected" ? "text-fault" : "text-pass"}>{eff.ip || eff.state}</Mono>
                </div>
              );
            })}
          </div>
        </Card>
      </div>
    </div>
  );
}
