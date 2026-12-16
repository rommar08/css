"use client";
// Minimal Swiss-grid UI primitives. 1px #E2E8F0 borders, cobalt accent, no gradients.
import { forwardRef, useEffect, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from "react";
import { X } from "lucide-react";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

type Variant = "primary" | "secondary" | "ghost" | "danger" | "success" | "dark";
const VARIANTS: Record<Variant, string> = {
  primary: "bg-accent text-white border-accent hover:bg-accent-hover",
  secondary: "bg-white text-ink border-line hover:bg-canvas",
  ghost: "bg-transparent text-ink border-transparent hover:bg-slate-100",
  danger: "bg-fault text-white border-fault hover:bg-red-600",
  success: "bg-pass text-white border-pass hover:bg-emerald-600",
  dark: "bg-ink text-white border-ink hover:bg-ink-2",
};

export const Button = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: "sm" | "md" | "lg"; loading?: boolean }>(
  function Button({ variant = "primary", size = "md", loading, className, children, disabled, ...rest }, ref) {
    const sz = size === "sm" ? "h-8 px-3 text-xs" : size === "lg" ? "h-11 px-5 text-sm" : "h-9 px-4 text-sm";
    return (
      <button
        ref={ref}
        disabled={disabled || loading}
        className={cx(
          "inline-flex items-center justify-center gap-2 rounded-md border font-medium transition-colors select-none",
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50 disabled:cursor-not-allowed",
          VARIANTS[variant],
          sz,
          className,
        )}
        {...rest}
      >
        {loading && <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-r-transparent" />}
        {children}
      </button>
    );
  },
);

export function Card({ className, children, title, subtitle, actions, padded = true }: { className?: string; children?: ReactNode; title?: ReactNode; subtitle?: ReactNode; actions?: ReactNode; padded?: boolean }) {
  return (
    <section className={cx("rounded-lg border border-line bg-surface elev-1", className)}>
      {(title || actions) && (
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-4 py-3">
          <div className="min-w-0">
            {title && <h3 className="text-sm font-semibold tracking-tight text-ink">{title}</h3>}
            {subtitle && <p className="mt-0.5 text-xs text-muted">{subtitle}</p>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={padded ? "p-4" : ""}>{children}</div>
    </section>
  );
}

type Tone = "neutral" | "accent" | "pass" | "warn" | "fault" | "dark";
const TONES: Record<Tone, string> = {
  neutral: "bg-slate-100 text-slate-700 border-line",
  accent: "bg-accent-soft text-accent border-blue-200",
  pass: "bg-pass-soft text-emerald-700 border-emerald-200",
  warn: "bg-warn-soft text-amber-700 border-amber-200",
  fault: "bg-fault-soft text-red-700 border-red-200",
  dark: "bg-ink text-white border-ink",
};
export function Badge({ tone = "neutral", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return <span className={cx("inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] font-medium leading-none", TONES[tone], className)}>{children}</span>;
}

export function Label({ children, required, htmlFor, hint }: { children: ReactNode; required?: boolean; htmlFor?: string; hint?: ReactNode }) {
  return (
    <label htmlFor={htmlFor} className="mb-1 flex items-baseline justify-between gap-2 text-xs font-medium text-ink">
      <span>
        {children}
        {required ? <span className="ml-0.5 text-fault">*</span> : <span className="ml-1 font-normal text-muted">(optional)</span>}
      </span>
      {hint && <span className="font-normal text-muted">{hint}</span>}
    </label>
  );
}

const inputCls =
  "h-9 w-full rounded-md border border-line bg-white px-3 text-sm text-ink placeholder:text-slate-400 focus:border-accent focus:outline-none focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50 disabled:text-muted";

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { mono?: boolean; invalid?: boolean }>(function Input({ className, mono, invalid, ...rest }, ref) {
  return <input ref={ref} className={cx(inputCls, mono && "font-mono", invalid && "border-fault focus:border-fault focus:ring-red-100", className)} {...rest} />;
});

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement> & { invalid?: boolean }>(function Select({ className, invalid, children, ...rest }, ref) {
  return (
    <select ref={ref} className={cx(inputCls, "pr-8", invalid && "border-fault", className)} {...rest}>
      {children}
    </select>
  );
});

export function FieldError({ children }: { children?: ReactNode }) {
  if (!children) return null;
  return <p className="mt-1 text-xs text-fault">{children}</p>;
}

export function Mono({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cx("font-mono text-[0.92em]", className)}>{children}</span>;
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="rounded border border-line bg-white px-1.5 py-0.5 font-mono text-[11px] text-ink elev-1">{children}</kbd>;
}

export function Toggle({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label?: ReactNode; disabled?: boolean }) {
  return (
    <label className={cx("inline-flex cursor-pointer items-center gap-2 text-sm", disabled && "opacity-50 cursor-not-allowed")}>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cx("relative h-5 w-9 rounded-full border transition-colors", checked ? "border-accent bg-accent" : "border-line bg-slate-200")}
      >
        <span className={cx("absolute top-0.5 h-3.5 w-3.5 rounded-full bg-white transition-all elev-1", checked ? "left-[18px]" : "left-0.5")} />
      </button>
      {label && <span className="text-ink">{label}</span>}
    </label>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange, className }: { tabs: { id: T; label: ReactNode; badge?: ReactNode }[]; value: T; onChange: (v: T) => void; className?: string }) {
  return (
    <div className={cx("scroll-thin flex gap-1 overflow-x-auto border-b border-line", className)} role="tablist">
      {tabs.map((t) => (
        <button
          key={t.id}
          role="tab"
          aria-selected={value === t.id}
          onClick={() => onChange(t.id)}
          className={cx(
            "-mb-px flex shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-2 text-sm transition-colors",
            value === t.id ? "border-accent font-medium text-accent" : "border-transparent text-muted hover:text-ink",
          )}
        >
          {t.label}
          {t.badge}
        </button>
      ))}
    </div>
  );
}

export function Modal({ open, onClose, title, children, footer, wide }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[100] flex items-end justify-center bg-slate-900/40 p-0 sm:items-center sm:p-4" onClick={onClose}>
      <div
        className={cx("flex max-h-[92vh] w-full flex-col rounded-t-xl border border-line bg-white elev-3 sm:rounded-xl", wide ? "sm:max-w-3xl" : "sm:max-w-lg")}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <h2 className="text-sm font-semibold">{title}</h2>
          <button onClick={onClose} className="rounded p-1 text-muted hover:bg-slate-100" aria-label="Close">
            <X size={16} />
          </button>
        </div>
        <div className="scroll-thin overflow-y-auto p-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-line px-4 py-3">{footer}</div>}
      </div>
    </div>
  );
}

export function Stat({ label, value, tone, mono }: { label: string; value: ReactNode; tone?: Tone; mono?: boolean }) {
  const color = tone === "pass" ? "text-pass" : tone === "fault" ? "text-fault" : tone === "warn" ? "text-warn" : tone === "accent" ? "text-accent" : "text-ink";
  return (
    <div className="rounded-lg border border-line bg-white p-3">
      <div className="text-[11px] font-medium uppercase tracking-wider text-muted">{label}</div>
      <div className={cx("mt-1 text-xl font-semibold tracking-tight", color, mono && "font-mono")}>{value}</div>
    </div>
  );
}

export function EmptyState({ icon, title, children }: { icon?: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-line p-8 text-center">
      {icon && <div className="text-muted">{icon}</div>}
      <div className="text-sm font-medium">{title}</div>
      {children && <div className="text-xs text-muted">{children}</div>}
    </div>
  );
}

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex items-center gap-2 text-sm text-muted">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-accent border-r-transparent" />
      {label}
    </div>
  );
}
