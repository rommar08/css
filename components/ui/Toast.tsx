"use client";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { CheckCircle2, AlertTriangle, XCircle, Info, Mail, X } from "lucide-react";
import { cx } from "./index";

type ToastTone = "info" | "pass" | "warn" | "fault" | "otp";
interface ToastItem {
  id: number;
  tone: ToastTone;
  title: string;
  body?: ReactNode;
  ttl: number;
}

const Ctx = createContext<{ toast: (t: Omit<ToastItem, "id" | "ttl"> & { ttl?: number }) => void } | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const toast = useCallback((t: Omit<ToastItem, "id" | "ttl"> & { ttl?: number }) => {
    const id = Date.now() + Math.random();
    const item = { ttl: 4500, ...t, id };
    setItems((x) => [...x.slice(-4), item]);
    setTimeout(() => setItems((x) => x.filter((i) => i.id !== id)), item.ttl);
  }, []);

  // Demo Mode: surface simulated e-mails containing OTP codes.
  useEffect(() => {
    const onOtp = (e: Event) => {
      const d = (e as CustomEvent<{ email: string; purpose: string; code: string }>).detail;
      const what = d.purpose === "signup" ? "Account verification" : d.purpose === "recovery" ? "Password reset" : "Change password";
      toast({
        tone: "otp",
        title: `Demo inbox · ${what} code`,
        body: (
          <span>
            Sent to <b>{d.email}</b>: <span className="font-mono text-base font-semibold tracking-[0.3em] text-accent">{d.code}</span>
          </span>
        ),
        ttl: 30000,
      });
    };
    window.addEventListener("css-demo-otp", onOtp);
    return () => window.removeEventListener("css-demo-otp", onOtp);
  }, [toast]);

  return (
    <Ctx.Provider value={{ toast }}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 top-2 z-[200] flex flex-col items-center gap-2 px-2 sm:inset-x-auto sm:right-4 sm:top-4 sm:items-end">
        {items.map((t) => {
          const Icon = t.tone === "pass" ? CheckCircle2 : t.tone === "warn" ? AlertTriangle : t.tone === "fault" ? XCircle : t.tone === "otp" ? Mail : Info;
          const color = t.tone === "pass" ? "text-pass" : t.tone === "warn" ? "text-warn" : t.tone === "fault" ? "text-fault" : "text-accent";
          return (
            <div key={t.id} className="pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-lg border border-line bg-white p-3 elev-3">
              <Icon size={18} className={cx("mt-0.5 shrink-0", color)} />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium">{t.title}</div>
                {t.body && <div className="mt-0.5 text-xs text-muted">{t.body}</div>}
              </div>
              <button className="text-muted hover:text-ink" onClick={() => setItems((x) => x.filter((i) => i.id !== t.id))} aria-label="Dismiss">
                <X size={14} />
              </button>
            </div>
          );
        })}
      </div>
    </Ctx.Provider>
  );
}

export function useToast() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useToast must be used inside <ToastProvider>");
  return c.toast;
}
