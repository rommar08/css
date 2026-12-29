"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { MailCheck } from "lucide-react";
import { backend, BackendError } from "@/lib/supabase";
import { isProfileComplete } from "@/lib/types";
import { useAuth } from "./AuthProvider";
import { AuthLayout } from "./AuthLayout";
import { OtpInput, useCooldown } from "./OtpInput";
import { Button, FieldError } from "@/components/ui";
import { useToast } from "@/components/ui/Toast";

/** Registration e-mail verification: 6-digit code + server-enforced 60s resend cooldown + 5-try lockout. */
export function VerifyOtpForm() {
  const email = useSearchParams().get("email") ?? "";
  const router = useRouter();
  const toast = useToast();
  const { refreshProfile } = useAuth();
  const [code, setCode] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const cd = useCooldown(60);

  const verify = async () => {
    if (!/^\d{6}$/.test(code)) return setErr("Enter the 6-digit numeric code.");
    setBusy(true);
    setErr("");
    try {
      await backend().verifySignupOtp(email, code);
      const p = await refreshProfile();
      toast({ tone: "pass", title: "E-mail verified", body: "Your account is now active." });
      router.replace(isProfileComplete(p) ? "/dashboard" : "/onboarding");
    } catch (x) {
      const be = x as BackendError;
      setErr(be.message || "Invalid or expired code. Request a new one.");
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    try {
      await backend().resendSignupOtp(email);
      cd.restart();
      toast({ tone: "info", title: "New 6-digit code sent", body: email });
    } catch (x) {
      setErr((x as Error).message);
    }
  };

  return (
    <AuthLayout title="Verify your e-mail" subtitle={<>We sent a 6-digit verification code to <b className="text-ink">{email || "your e-mail"}</b>.</>} footer={<Link href="/login" className="text-accent">Back to sign in</Link>}>
      <div className="space-y-4">
        <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-accent-soft text-accent"><MailCheck size={22} /></div>
        <OtpInput value={code} onChange={setCode} invalid={!!err} />
        <FieldError>{err}</FieldError>
        <Button className="w-full" size="lg" loading={busy} onClick={verify} disabled={code.length !== 6}>Verify & activate account</Button>
        <div className="text-center text-sm text-muted">
          Didn&apos;t get it?{" "}
          {cd.ready ? <button className="font-medium text-accent" onClick={resend}>Resend code</button> : <span className="font-mono">Resend in {cd.left}s</span>}
        </div>
      </div>
    </AuthLayout>
  );
}
