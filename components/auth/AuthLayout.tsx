"use client";
import Link from "next/link";
import type { ReactNode } from "react";
import { FlaskConical } from "lucide-react";
import { isSupabaseConfigured } from "@/lib/supabase";
import { Brand } from "@/components/layout/AppShell";

/** Split-screen auth layout: technical panel (desktop) + form card. */
export function AuthLayout({ title, subtitle, children, footer, wide }: { title: string; subtitle?: ReactNode; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <aside className="grid-bg-dark relative hidden flex-col justify-between border-r border-slate-800 p-10 text-slate-300 lg:flex">
        <Link href="/">
          <Brand dark />
        </Link>
        <div className="max-w-md">
          <div className="font-mono text-[11px] uppercase tracking-wider text-accent">Qualification · CSS NC II</div>
          <h2 className="mt-2 text-3xl font-semibold tracking-tight text-white">Train like the assessment day.</h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-400">
            Hands-on simulations for all four Certificates of Competency — hardware assembly, cabling, Windows Server domain setup, and real fault troubleshooting — scored against a TESDA-style Performance Evaluation Checklist.
          </p>
          <div className="mt-8 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-slate-800 bg-slate-800 font-mono text-xs">
            {[
              ["COC 1", "Install & Configure"],
              ["COC 2", "Computer Networks"],
              ["COC 3", "Computer Servers"],
              ["COC 4", "Maintain & Repair"],
            ].map(([a, b]) => (
              <div key={a} className="bg-ink p-3">
                <div className="text-accent">{a}</div>
                <div className="mt-0.5 font-sans text-slate-300">{b}</div>
              </div>
            ))}
          </div>
        </div>
        <div className="font-mono text-[11px] text-slate-500">SRV-DC01 · 192.168.10.1/24 · css.local</div>
      </aside>

      <main className="flex flex-col items-center justify-center bg-canvas px-4 py-10 sm:px-8">
        <div className="mb-6 lg:hidden">
          <Link href="/">
            <Brand />
          </Link>
        </div>
        <div className={wide ? "w-full max-w-2xl" : "w-full max-w-md"}>
          {!isSupabaseConfigured && (
            <div className="mb-4 flex items-start gap-2 rounded-md border border-amber-200 bg-warn-soft px-3 py-2 text-xs text-amber-800">
              <FlaskConical size={14} className="mt-0.5 shrink-0" />
              <span>
                <b>Demo Mode:</b> Supabase is not configured, data is stored in this browser and verification codes appear as on-screen “inbox” notifications. Demo admin: <span className="font-mono">admin@demo.local / Admin@123</span>
              </span>
            </div>
          )}
          <div className="rounded-xl border border-line bg-white p-5 elev-2 sm:p-7">
            <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
            {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
            <div className="mt-6">{children}</div>
          </div>
          {footer && <div className="mt-4 text-center text-sm text-muted">{footer}</div>}
        </div>
      </main>
    </div>
  );
}
