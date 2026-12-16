"use client";
// Adaptive guidance: detailed step-by-step hints for beginners, concise prompts for TESDA trainees / retakers.
import { useState, type ReactNode } from "react";
import { Lightbulb, ChevronDown } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { cx } from "./index";

/**
 * <Hint concise="Set SATA mode → AHCI." detailed={<ol>…</ol>} />
 * Shows `detailed` for Beginner/SHS/College levels, `concise` for TESDA Trainee/Retaker.
 * In Official Assessment mode hints are hidden unless `always` is set.
 */
export function Hint({ concise, detailed, title = "Hint", always, official, className }: { concise: ReactNode; detailed?: ReactNode; title?: string; always?: boolean; official?: boolean; className?: string }) {
  const { hintLevel } = useAuth();
  const [open, setOpen] = useState(hintLevel === "detailed");
  if (official && !always) return null;
  const body = hintLevel === "detailed" && detailed ? detailed : concise;
  return (
    <div className={cx("rounded-md border border-blue-200 bg-accent-soft text-xs text-ink", className)}>
      <button type="button" onClick={() => setOpen((o) => !o)} className="flex w-full items-center gap-2 px-3 py-2 text-left font-medium text-accent">
        <Lightbulb size={14} />
        <span className="flex-1">
          {title}
          <span className="ml-2 font-normal text-muted">{hintLevel === "detailed" ? "Step-by-step guidance" : "Concise prompt"}</span>
        </span>
        <ChevronDown size={14} className={cx("transition-transform", open && "rotate-180")} />
      </button>
      {open && <div className="border-t border-blue-200 px-3 py-2 leading-relaxed [&_li]:ml-4 [&_ol]:list-decimal [&_ul]:list-disc">{body}</div>}
    </div>
  );
}
