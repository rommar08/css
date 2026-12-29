"use client";
import Link from "next/link";
import { Cpu, Network, Server, Wrench, Monitor, ArrowRight } from "lucide-react";
import { Brand } from "@/components/layout/AppShell";
import { useAuth } from "@/components/auth/AuthProvider";

export const COCS = [
  { n: 1, href: "/coc1", icon: Cpu, title: "Install and Configure Computer Systems", items: ["OHS & tools", "Hardware assembly", "Rufus & BIOS/UEFI", "OS install & drivers"] },
  { n: 2, href: "/coc2", icon: Network, title: "Set-Up Computer Networks", items: ["T568A/B crimping", "Punch-down & LAN tester", "Router / AP config", "Client IPv4 & sharing"] },
  { n: 3, href: "/coc3", icon: Server, title: "Set-Up Computer Servers", items: ["AD DS, DNS, DHCP", "Domain controller", "GPO folder redirection", "Client domain join"] },
  { n: 4, href: "/coc4", icon: Wrench, title: "Maintain and Repair Systems & Networks", items: ["10 real exam faults", "Fault-injection lab", "Fix guide", "Diagnostics"] },
];

export function Landing() {
  const { session } = useAuth();
  return (
    <div className="min-h-dvh bg-canvas">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <Brand />
          <div className="flex gap-2">
            {session ? (
              <Link href="/dashboard" className="rounded-md bg-accent px-4 py-2 text-sm font-medium text-white">Open dashboard</Link>
            ) : (
              <>
                <Link href="/login" className="rounded-md border border-line px-4 py-2 text-sm font-medium">Sign in</Link>
                <Link href="/register" className="rounded-md bg-accent px-4 py-2 text-sm font-medium text-white">Register</Link>
              </>
            )}
          </div>
        </div>
      </header>
      <section className="grid-bg border-b border-line">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:py-24">
          <div className="font-mono text-xs font-semibold uppercase tracking-wider text-accent">TESDA · Computer Systems Servicing NC II</div>
          <h1 className="mt-3 max-w-3xl text-3xl font-semibold tracking-tight sm:text-5xl">Practical assessment training, simulated end-to-end.</h1>
          <p className="mt-4 max-w-2xl text-muted">Assemble a PC, crimp cables, build a <span className="font-mono text-ink">css.local</span> domain on a persistent Virtual Computer, and repair real-world exam faults — scored against a Performance Evaluation Checklist.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href={session ? "/dashboard" : "/register"} className="inline-flex items-center gap-2 rounded-md bg-accent px-5 py-2.5 text-sm font-medium text-white">Start training <ArrowRight size={16} /></Link>
            <Link href="/virtual-computer" className="inline-flex items-center gap-2 rounded-md border border-line bg-white px-5 py-2.5 text-sm font-medium"><Monitor size={16} /> Virtual Computer</Link>
          </div>
        </div>
      </section>
      <section className="mx-auto grid max-w-6xl gap-px overflow-hidden px-4 py-12 sm:grid-cols-2 lg:grid-cols-4">
        {COCS.map((c) => (
          <div key={c.n} className="border border-line bg-white p-5">
            <c.icon size={20} className="text-accent" />
            <div className="mt-3 font-mono text-xs text-accent">COC {c.n}</div>
            <div className="mt-1 text-sm font-semibold">{c.title}</div>
            <ul className="mt-3 space-y-1 text-xs text-muted">{c.items.map((i) => <li key={i}>— {i}</li>)}</ul>
          </div>
        ))}
      </section>
    </div>
  );
}
