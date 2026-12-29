"use client";
import { useEffect, useRef, useState } from "react";
import { cx } from "@/components/ui";

/** Six separate digit boxes with paste support, auto-advance and backspace navigation. */
export function OtpInput({ value, onChange, disabled, invalid, autoFocus = true }: { value: string; onChange: (v: string) => void; disabled?: boolean; invalid?: boolean; autoFocus?: boolean }) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const digits = Array.from({ length: 6 }, (_, i) => value[i] ?? "");

  useEffect(() => {
    if (autoFocus) refs.current[0]?.focus();
  }, [autoFocus]);

  const setAt = (i: number, d: string) => {
    const arr = digits.slice();
    arr[i] = d;
    onChange(arr.join("").slice(0, 6));
  };

  return (
    <div className="flex justify-between gap-2" onPaste={(e) => {
      const t = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
      if (t) {
        e.preventDefault();
        onChange(t);
        refs.current[Math.min(t.length, 5)]?.focus();
      }
    }}>
      {digits.map((d, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          inputMode="numeric"
          autoComplete={i === 0 ? "one-time-code" : "off"}
          maxLength={1}
          disabled={disabled}
          aria-label={`Digit ${i + 1}`}
          value={d}
          onChange={(e) => {
            const v = e.target.value.replace(/\D/g, "").slice(-1);
            setAt(i, v);
            if (v && i < 5) refs.current[i + 1]?.focus();
          }}
          onKeyDown={(e) => {
            if (e.key === "Backspace" && !digits[i] && i > 0) refs.current[i - 1]?.focus();
            if (e.key === "ArrowLeft" && i > 0) refs.current[i - 1]?.focus();
            if (e.key === "ArrowRight" && i < 5) refs.current[i + 1]?.focus();
          }}
          className={cx(
            "h-12 w-full min-w-0 max-w-12 rounded-md border bg-white text-center font-mono text-xl font-semibold text-ink focus:outline-none focus:ring-2",
            invalid ? "border-fault focus:ring-red-100" : "border-line focus:border-accent focus:ring-blue-100",
          )}
        />
      ))}
    </div>
  );
}

/** 60-second resend cooldown hook. */
export function useCooldown(seconds = 60, startImmediately = true) {
  const [left, setLeft] = useState(startImmediately ? seconds : 0);
  useEffect(() => {
    if (left <= 0) return;
    const t = setTimeout(() => setLeft((l) => l - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);
  return { left, restart: () => setLeft(seconds), ready: left <= 0 };
}
