"use client";
// Small Windows-flavoured UI kit used inside Virtual OS apps (design-system colours only).
import type { ReactNode } from "react";
import { cx } from "@/components/ui";

export function WinSection({ title, children, className, actions }: { title?: ReactNode; children: ReactNode; className?: string; actions?: ReactNode }) {
  return (
    <section className={cx("rounded border border-line bg-white", className)}>
      {title && <div className="flex items-center justify-between border-b border-line bg-canvas px-3 py-1.5 text-xs font-semibold"><span>{title}</span>{actions}</div>}
      <div className="p-3">{children}</div>
    </section>
  );
}

export function WinRow({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className="grid grid-cols-1 items-center gap-1 py-1 text-xs @sm:grid-cols-[170px_1fr] sm:grid-cols-[170px_1fr]">
      <div className="text-muted">{label}</div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function WinInput({ value, onChange, mono = true, placeholder, disabled, invalid, type = "text" }: { value: string; onChange: (v: string) => void; mono?: boolean; placeholder?: string; disabled?: boolean; invalid?: boolean; type?: string }) {
  return (
    <input
      type={type}
      value={value}
      disabled={disabled}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      className={cx("h-7 w-full rounded-sm border bg-white px-2 text-xs focus:border-accent focus:outline-none disabled:bg-slate-100 disabled:text-slate-400", mono && "font-mono", invalid ? "border-fault" : "border-slate-300")}
    />
  );
}

export function WinBtn({ children, onClick, primary, disabled, danger, className }: { children: ReactNode; onClick?: () => void; primary?: boolean; disabled?: boolean; danger?: boolean; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cx("h-7 rounded-sm border px-3 text-xs disabled:opacity-40", primary ? "border-accent bg-accent text-white hover:bg-accent-hover" : danger ? "border-red-300 bg-white text-fault hover:bg-fault-soft" : "border-slate-300 bg-white hover:bg-slate-50", className)}
    >
      {children}
    </button>
  );
}

export function WinCheck({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; disabled?: boolean }) {
  return (
    <label className={cx("flex cursor-pointer items-center gap-2 py-0.5 text-xs", disabled && "opacity-50")}>
      <input type="checkbox" className="accent-[#2563EB]" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}</span>
    </label>
  );
}

export function WinRadio({ checked, onChange, label, name }: { checked: boolean; onChange: () => void; label: ReactNode; name: string }) {
  return (
    <label className="flex cursor-pointer items-center gap-2 py-0.5 text-xs">
      <input type="radio" name={name} className="accent-[#2563EB]" checked={checked} onChange={onChange} />
      <span>{label}</span>
    </label>
  );
}

export function WinMsg({ tone = "info", children }: { tone?: "info" | "pass" | "warn" | "fault"; children: ReactNode }) {
  const c = tone === "pass" ? "border-emerald-200 bg-pass-soft text-emerald-800" : tone === "warn" ? "border-amber-200 bg-warn-soft text-amber-800" : tone === "fault" ? "border-red-200 bg-fault-soft text-red-800" : "border-blue-200 bg-accent-soft text-blue-900";
  return <div className={cx("whitespace-pre-wrap rounded-sm border px-2.5 py-2 text-xs", c)}>{children}</div>;
}

/** MMC-style layout: tree | content (stacks on narrow containers). */
export function Mmc({ tree, children }: { tree: ReactNode; children: ReactNode }) {
  return (
    <div className="flex h-full min-h-0 flex-col md:flex-row">
      <nav className="scroll-thin max-h-40 shrink-0 overflow-auto border-b border-line bg-canvas p-2 text-xs md:max-h-none md:w-52 md:border-b-0 md:border-r">{tree}</nav>
      <div className="scroll-thin min-h-0 flex-1 overflow-auto p-3">{children}</div>
    </div>
  );
}

export function TreeItem({ label, active, onClick, depth = 0, icon }: { label: ReactNode; active?: boolean; onClick?: () => void; depth?: number; icon?: ReactNode }) {
  return (
    <button onClick={onClick} style={{ paddingLeft: 6 + depth * 12 }} className={cx("flex w-full items-center gap-1.5 rounded-sm py-1 pr-2 text-left text-xs", active ? "bg-accent text-white" : "hover:bg-slate-200/60")}>
      {icon}
      <span className="truncate">{label}</span>
    </button>
  );
}

export function WinTable({ head, rows, onRow, selected }: { head: string[]; rows: ReactNode[][]; onRow?: (i: number) => void; selected?: number }) {
  return (
    <div className="overflow-x-auto rounded-sm border border-line">
      <table className="w-full text-left text-xs">
        <thead className="bg-canvas text-muted"><tr>{head.map((h) => <th key={h} className="whitespace-nowrap border-b border-line px-2 py-1.5 font-medium">{h}</th>)}</tr></thead>
        <tbody>
          {rows.length === 0 && <tr><td colSpan={head.length} className="px-2 py-3 text-center text-muted">There are no items to show in this view.</td></tr>}
          {rows.map((r, i) => (
            <tr key={i} onClick={() => onRow?.(i)} className={cx("border-b border-line last:border-0", onRow && "cursor-pointer hover:bg-slate-50", selected === i && "bg-accent-soft")}>
              {r.map((c, j) => <td key={j} className="whitespace-nowrap px-2 py-1.5">{c}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
