"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import {
  LayoutDashboard,
  Cpu,
  Network,
  Server,
  Wrench,
  Monitor,
  UserCog,
  ShieldCheck,
  LogOut,
  Menu,
  X,
  Lock,
  FlaskConical,
} from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { isSupabaseConfigured } from "@/lib/supabase";
import { Badge, cx } from "@/components/ui";

const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/coc1", label: "COC 1 · Install & Configure", icon: Cpu, coc: 1 as const },
  { href: "/coc2", label: "COC 2 · Computer Networks", icon: Network, coc: 2 as const },
  { href: "/coc3", label: "COC 3 · Computer Servers", icon: Server, coc: 3 as const },
  { href: "/coc4", label: "COC 4 · Maintain & Repair", icon: Wrench, coc: 4 as const },
  { href: "/virtual-computer", label: "Virtual Computer", icon: Monitor },
  { href: "/account", label: "Account Settings", icon: UserCog },
];

export function Brand({ dark }: { dark?: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <div className={cx("grid h-8 w-8 place-items-center rounded-md border font-mono text-[11px] font-bold", dark ? "border-slate-700 bg-ink-2 text-white" : "border-line bg-ink text-white")}>CSS</div>
      <div className="leading-tight">
        <div className={cx("text-sm font-semibold tracking-tight", dark ? "text-white" : "text-ink")}>CSS NC II Trainer</div>
        <div className={cx("text-[10px] uppercase tracking-wider", dark ? "text-slate-400" : "text-muted")}>TESDA · Practical Assessment</div>
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const { profile, isAdmin, settings, signOut } = useAuth();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const nav = (
    <nav className="flex flex-1 flex-col gap-0.5 p-3">
      {NAV.map((n) => {
        const active = pathname === n.href || pathname.startsWith(n.href + "/");
        const locked = n.coc && settings.locked[`coc${n.coc}`] && !isAdmin;
        return (
          <Link
            key={n.href}
            href={n.href}
            onClick={() => setOpen(false)}
            className={cx(
              "flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm transition-colors",
              active ? "bg-accent text-white" : "text-slate-300 hover:bg-ink-2 hover:text-white",
            )}
          >
            <n.icon size={16} className="shrink-0" />
            <span className="flex-1 truncate">{n.label}</span>
            {locked && <Lock size={12} className="opacity-70" />}
          </Link>
        );
      })}
      {isAdmin && (
        <>
          <div className="mt-4 px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">Assessor</div>
          <Link
            href="/admin"
            onClick={() => setOpen(false)}
            className={cx(
              "flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm",
              pathname.startsWith("/admin") ? "bg-accent text-white" : "text-slate-300 hover:bg-ink-2 hover:text-white",
            )}
          >
            <ShieldCheck size={16} /> Admin Control Panel
          </Link>
        </>
      )}
    </nav>
  );

  const footer = (
    <div className="border-t border-slate-800 p-3">
      {!isSupabaseConfigured && (
        <div className="mb-2 flex items-center gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-1.5 text-[11px] text-amber-300">
          <FlaskConical size={12} /> Demo Mode (local data)
        </div>
      )}
      <div className="flex items-center gap-2">
        <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-ink-2 font-mono text-xs text-white">
          {(profile?.first_name?.[0] ?? "?") + (profile?.last_name?.[0] ?? "")}
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-xs font-medium text-white">{profile?.full_name}</div>
          <div className="truncate text-[10px] text-slate-400">{profile?.knowledge_level}</div>
        </div>
        <button onClick={signOut} className="rounded p-1.5 text-slate-400 hover:bg-ink-2 hover:text-white" title="Sign out" aria-label="Sign out">
          <LogOut size={16} />
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-dvh bg-canvas">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-slate-800 bg-ink lg:flex">
        <div className="border-b border-slate-800 p-4">
          <Brand dark />
        </div>
        <div className="scroll-thin flex flex-1 flex-col overflow-y-auto">{nav}</div>
        {footer}
      </aside>

      {/* Mobile top bar */}
      <div className="fixed inset-x-0 top-0 z-40 flex h-14 items-center justify-between border-b border-slate-800 bg-ink px-3 lg:hidden">
        <Brand dark />
        <div className="flex items-center gap-2">
          {profile?.role === "admin" && <Badge tone="accent">Admin</Badge>}
          <button onClick={() => setOpen(true)} className="rounded p-2 text-white" aria-label="Open menu">
            <Menu size={20} />
          </button>
        </div>
      </div>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" onClick={() => setOpen(false)}>
          <div className="absolute inset-0 bg-slate-900/50" />
          <aside className="absolute right-0 top-0 flex h-full w-72 max-w-[85vw] flex-col bg-ink" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-slate-800 p-4">
              <Brand dark />
              <button onClick={() => setOpen(false)} className="text-slate-400" aria-label="Close menu">
                <X size={18} />
              </button>
            </div>
            <div className="scroll-thin flex flex-1 flex-col overflow-y-auto">{nav}</div>
            {footer}
          </aside>
        </div>
      )}

      <main className="min-w-0 flex-1 pt-14 lg:pt-0">{children}</main>
    </div>
  );
}

/** Standard page wrapper with title row. */
export function PageHeader({ eyebrow, title, description, actions }: { eyebrow?: string; title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line bg-white px-4 py-5 sm:px-6">
      <div className="min-w-0">
        {eyebrow && <div className="font-mono text-[11px] font-semibold uppercase tracking-wider text-accent">{eyebrow}</div>}
        <h1 className="mt-1 text-xl font-semibold tracking-tight sm:text-2xl">{title}</h1>
        {description && <p className="mt-1 max-w-3xl text-sm text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}
