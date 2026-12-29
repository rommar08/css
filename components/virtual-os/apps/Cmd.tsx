"use client";
import { useEffect, useRef, useState } from "react";
import type { VosAppProps } from "../types";
import { promptFor, runCommand } from "../cmd/interpreter";
import { useLab } from "@/lib/store/lab";

const CHIPS = ["ipconfig /all", "ipconfig /renew", "ipconfig /flushdns", "ping css.local", "ping 192.168.10.1", "nslookup css.local", "gpupdate /force", "net user", "systeminfo", "cls"];

export function CmdApp({ machine, close }: VosAppProps) {
  const ver = machine === "server" ? "10.0.20348.2113" : "10.0.22631.2861";
  const [lines, setLines] = useState<string[]>([`Microsoft Windows [Version ${ver}]`, "(c) Microsoft Corporation. All rights reserved.", ""]);
  const [input, setInput] = useState("");
  const [hist, setHist] = useState<string[]>([]);
  const [hi, setHi] = useState(-1);
  const endRef = useRef<HTMLDivElement>(null);
  const inRef = useRef<HTMLInputElement>(null);
  useLab((s) => s.machines[machine].loggedInUser); // re-render prompt on logon change
  const prompt = promptFor(machine);

  useEffect(() => endRef.current?.scrollIntoView({ block: "end" }), [lines]);

  const exec = (cmd: string) => {
    const r = runCommand(cmd, machine);
    if (r.exit) return close();
    setLines((l) => (r.clear ? [] : [...l, prompt + cmd, ...r.lines]));
    if (cmd.trim()) setHist((h) => [cmd, ...h].slice(0, 50));
    setHi(-1);
    setInput("");
  };

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#0C0C0C] font-mono text-[12.5px] leading-[1.35] text-slate-200" onClick={() => inRef.current?.focus()}>
      <div className="scroll-thin min-h-0 flex-1 overflow-auto whitespace-pre p-2">
        {lines.map((l, i) => <div key={i}>{l || "\u00a0"}</div>)}
        <div className="flex">
          <span>{prompt}</span>
          <input
            ref={inRef}
            autoFocus
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") exec(input);
              else if (e.key === "ArrowUp") { e.preventDefault(); const n = Math.min(hi + 1, hist.length - 1); if (hist[n] !== undefined) { setHi(n); setInput(hist[n]); } }
              else if (e.key === "ArrowDown") { e.preventDefault(); const n = hi - 1; setHi(Math.max(n, -1)); setInput(n >= 0 ? hist[n] : ""); }
              else if (e.key === "l" && e.ctrlKey) { e.preventDefault(); setLines([]); }
            }}
            className="min-w-0 flex-1 bg-transparent text-slate-100 caret-slate-100 outline-none"
            aria-label="Command input"
          />
        </div>
        <div ref={endRef} />
      </div>
      <div className="scroll-thin flex gap-1.5 overflow-x-auto border-t border-slate-800 bg-ink p-1.5">
        {CHIPS.map((c) => (
          <button key={c} onClick={(e) => { e.stopPropagation(); exec(c); }} className="shrink-0 rounded border border-slate-700 px-2 py-1 text-[11px] text-slate-300 hover:border-accent hover:text-white">{c}</button>
        ))}
      </div>
    </div>
  );
}
