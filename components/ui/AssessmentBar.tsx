"use client";
import { useState } from "react";
import { Lock, Play, Send, Timer, CheckCircle2, XCircle, ListChecks } from "lucide-react";
import type { AssessmentApi } from "@/lib/assessment";
import { Badge, Button, Modal, cx } from "./index";

function fmt(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

/** Sticky header for each COC: mode, countdown, progress, start / submit, live rubric. */
export function AssessmentBar({ a, coc, title }: { a: AssessmentApi; coc: number; title: string }) {
  const [showRubric, setShowRubric] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const done = a.rubric.filter((r) => a.results[r.key]).length;
  const passed = a.rubric.filter((r) => a.results[r.key]?.passed).length;
  const low = a.remainingSec !== null && a.remainingSec < 300;

  if (a.locked)
    return (
      <div className="flex items-center gap-3 rounded-lg border border-amber-200 bg-warn-soft px-4 py-3 text-sm text-amber-800">
        <Lock size={16} /> COC {coc} is currently locked by your assessor. Contact your trainer to unlock it.
      </div>
    );

  return (
    <div className="sticky top-14 z-20 rounded-lg border border-line bg-white/95 px-3 py-2 backdrop-blur elev-1 lg:top-0">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-semibold text-accent">COC {coc}</span>
            <span className="truncate text-sm font-semibold">{title}</span>
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted">
            <Badge tone={a.mode === "official" ? "fault" : "accent"}>{a.mode === "official" ? "Official Assessment" : "Practice Mode"}</Badge>
            <span>Passing {a.passingPct}%</span>
            <span>·</span>
            <span>Time limit {a.timeLimitMin}m</span>
          </div>
        </div>

        {a.active ? (
          <>
            <div className="flex items-center gap-3">
              <div className="text-right">
                <div className="text-[10px] uppercase tracking-wider text-muted">Progress</div>
                <div className="font-mono text-sm">
                  <span className="text-pass">{passed}</span>/<span>{done}</span>/<span className="text-muted">{a.rubric.length}</span>
                </div>
              </div>
              <div className="text-right">
                <div className="text-[10px] uppercase tracking-wider text-muted">Score</div>
                <div className={cx("font-mono text-sm font-semibold", a.score >= a.passingPct ? "text-pass" : "text-ink")}>{a.score}%</div>
              </div>
              <div className={cx("flex items-center gap-1.5 rounded-md border px-2 py-1 font-mono text-sm", low ? "border-red-200 bg-fault-soft text-fault" : "border-line")}>
                <Timer size={14} />
                {a.remainingSec !== null ? fmt(a.remainingSec) : fmt(a.elapsedSec)}
              </div>
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant="secondary" onClick={() => setShowRubric(true)}>
                <ListChecks size={14} /> PEC
              </Button>
              <Button size="sm" onClick={() => setConfirm(true)}>
                <Send size={14} /> Submit
              </Button>
            </div>
          </>
        ) : (
          <div className="flex items-center gap-2">
            {a.lastResult && (
              <Badge tone={a.lastResult.passed ? "pass" : "fault"}>
                Last: {a.lastResult.score}% {a.lastResult.passed ? "Competent" : "Not Yet Competent"}
              </Badge>
            )}
            <Button size="sm" onClick={a.start}>
              <Play size={14} /> Start {a.mode === "official" ? "assessment" : "practice"}
            </Button>
          </div>
        )}
      </div>

      <Modal open={showRubric} onClose={() => setShowRubric(false)} title={`Performance Evaluation Checklist — COC ${coc}`} wide>
        <ul className="divide-y divide-line text-sm">
          {a.rubric.map((r, i) => {
            const res = a.results[r.key];
            return (
              <li key={r.key} className="flex items-start gap-3 py-2">
                <span className="w-6 shrink-0 font-mono text-xs text-muted">{String(i + 1).padStart(2, "0")}</span>
                <span className="flex-1">{r.label}</span>
                {res ? res.passed ? <CheckCircle2 size={16} className="text-pass" /> : <XCircle size={16} className="text-fault" /> : <span className="text-xs text-muted">—</span>}
              </li>
            );
          })}
        </ul>
      </Modal>

      <Modal
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Submit for evaluation?"
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirm(false)}>
              Keep working
            </Button>
            <Button
              onClick={async () => {
                setConfirm(false);
                await a.finish("completed");
              }}
            >
              Submit
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted">
          You completed {done} of {a.rubric.length} PEC items ({passed} passed). Current score: <b className="text-ink">{a.score}%</b> — passing is {a.passingPct}%.
          {a.mode === "official" && " Official attempts cannot be resumed after submission."}
        </p>
      </Modal>
    </div>
  );
}
