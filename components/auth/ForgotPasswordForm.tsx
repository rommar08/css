"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { backend, BackendError } from "@/lib/supabase";
import { AuthLayout } from "./AuthLayout";
import { OtpInput, useCooldown } from "./OtpInput";
import { passwordIssues, PasswordInput, PasswordStrength } from "./ProfileFields";
import { Button, FieldError, Input, Label } from "@/components/ui";
import { useToast } from "@/components/ui/Toast";

/** Forgot password: e-mail → 6-digit OTP code (with 5-try brute-force lockout) → new password. */
export function ForgotPasswordForm() {
  const router = useRouter();
  const params = useSearchParams();
  const toast = useToast();
  const [step, setStep] = useState<"email" | "code" | "password">(params.get("verified") === "1" ? "password" : "email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const cd = useCooldown(60, false);

  const run = async (fn: () => Promise<void>) => {
    setErr("");
    setBusy(true);
    try {
      await fn();
    } catch (x) {
      const be = x as BackendError;
      setErr(be.message || "Invalid or expired verification code.");
    } finally {
      setBusy(false);
    }
  };

  const send = () =>
    run(async () => {
      if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error("Enter a valid e-mail address.");
      await backend().sendRecoveryOtp(email.trim().toLowerCase());
      cd.restart();
      setStep("code");
    });

  return (
    <AuthLayout
      title="Reset your password"
      subtitle={step === "email" ? "We'll e-mail you a 6-digit verification code." : step === "code" ? <>Enter the 6-digit code sent to <b className="text-ink">{email}</b>.</> : "Choose a strong new password."}
      footer={<Link href="/login" className="text-accent">Back to sign in</Link>}
    >
      <ol className="mb-5 grid grid-cols-3 gap-1 font-mono text-[10px] uppercase tracking-wider">
        {["E-mail", "Verify code", "New password"].map((s, i) => (
          <li key={s} className={`border-t-2 pt-1 ${i <= ["email", "code", "password"].indexOf(step) ? "border-accent text-accent" : "border-line text-muted"}`}>{s}</li>
        ))}
      </ol>
      {step === "email" && (
        <form onSubmit={(e) => { e.preventDefault(); send(); }} className="space-y-4">
          <div>
            <Label required htmlFor="f-email">E-mail</Label>
            <Input id="f-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <FieldError>{err}</FieldError>
          <Button type="submit" className="w-full" size="lg" loading={busy}>Send 6-digit verification code</Button>
        </form>
      )}
      {step === "code" && (
        <div className="space-y-4">
          <OtpInput value={code} onChange={setCode} invalid={!!err} />
          <FieldError>{err}</FieldError>
          <Button className="w-full" size="lg" loading={busy} disabled={code.length !== 6} onClick={() => run(async () => { await backend().verifyRecoveryOtp(email.trim().toLowerCase(), code); setStep("password"); })}>Verify 6-digit code</Button>
          <div className="text-center text-sm text-muted">
            {cd.ready ? <button className="font-medium text-accent" onClick={send}>Resend code</button> : <span className="font-mono">Resend in {cd.left}s</span>}
          </div>
        </div>
      )}
      {step === "password" && (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            run(async () => {
              const pi = passwordIssues(pw);
              if (pi.length) throw new Error(`Password needs ${pi.join(", ")}.`);
              if (pw !== pw2) throw new Error("Passwords do not match.");
              await backend().updatePassword(pw);
              toast({ tone: "pass", title: "Password updated" });
              router.replace("/dashboard");
            });
          }}
        >
          <div>
            <Label required htmlFor="f-pw">New password</Label>
            <PasswordInput id="f-pw" value={pw} onChange={setPw} />
            <PasswordStrength pw={pw} />
          </div>
          <div>
            <Label required htmlFor="f-pw2">Confirm new password</Label>
            <PasswordInput id="f-pw2" value={pw2} onChange={setPw2} />
          </div>
          <FieldError>{err}</FieldError>
          <Button type="submit" className="w-full" size="lg" loading={busy}>Save new password</Button>
        </form>
      )}
    </AuthLayout>
  );
}
