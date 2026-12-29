"use client";
import { useState } from "react";
import { backend, BackendError } from "@/lib/supabase";
import { useAuth } from "./AuthProvider";
import { OtpInput, useCooldown } from "./OtpInput";
import { emptyDraft, passwordIssues, PasswordInput, PasswordStrength, ProfileFields, toProfileInput, validateProfile, type ProfileErrors } from "./ProfileFields";
import { PageHeader } from "@/components/layout/AppShell";
import { Badge, Button, Card, FieldError, Label, Mono } from "@/components/ui";
import { useToast } from "@/components/ui/Toast";

export function AccountSettings() {
  const { session, profile, refreshProfile, hintLevel } = useAuth();
  const toast = useToast();
  const [draft, setDraft] = useState(emptyDraft(profile));
  const [errors, setErrors] = useState<ProfileErrors>({});
  const [busy, setBusy] = useState(false);

  const save = async () => {
    const er = validateProfile(draft);
    setErrors(er);
    if (Object.keys(er).length || !session) return;
    setBusy(true);
    try {
      await backend().saveOwnProfile(session.userId, session.email, toProfileInput(draft));
      await refreshProfile();
      toast({ tone: "pass", title: "Profile saved" });
    } catch (x) {
      toast({ tone: "fault", title: "Save failed", body: (x as Error).message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader eyebrow="Account" title="Account Settings" description="Update your trainee profile and password." />
      <div className="grid gap-4 p-4 sm:p-6 xl:grid-cols-[1fr_380px]">
        <Card title="Trainee profile" subtitle={<>Signed in as <Mono>{session?.email}</Mono></>} actions={<Badge tone="accent">Hints: {hintLevel}</Badge>}>
          <ProfileFields value={draft} onChange={setDraft} errors={errors} />
          <div className="mt-5 flex justify-end"><Button loading={busy} onClick={save}>Save profile</Button></div>
        </Card>
        <ChangePassword />
      </div>
    </div>
  );
}

/** Logged-in change password: request e-mail code → verify → new password. */
function ChangePassword() {
  const toast = useToast();
  const [step, setStep] = useState<"idle" | "code" | "password">("idle");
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
      if (be.code === "otp_invalid" || /nonce|reauth/i.test(be.message)) {
        setErr("Invalid or expired verification code.");
        setStep("code");
      } else setErr(be.message);
    } finally {
      setBusy(false);
    }
  };
  const send = () => run(async () => { await backend().sendReauthOtp(); cd.restart(); setStep("code"); });

  return (
    <Card title="Change password" subtitle="A 6-digit verification code will be sent to your e-mail first.">
      {step === "idle" && <Button className="w-full" loading={busy} onClick={send}>Send verification code</Button>}
      {step === "code" && (
        <div className="space-y-3">
          <Label required>Verification code</Label>
          <OtpInput value={code} onChange={setCode} invalid={!!err} />
          <Button className="w-full" loading={busy} disabled={code.length !== 6} onClick={() => run(async () => { if (!(await backend().checkReauthOtp(code))) throw new BackendError("bad", "otp_invalid"); setStep("password"); })}>Verify code</Button>
          <div className="text-center text-xs text-muted">{cd.ready ? <button className="text-accent" onClick={send}>Resend code</button> : <span className="font-mono">Resend in {cd.left}s</span>}</div>
        </div>
      )}
      {step === "password" && (
        <div className="space-y-3">
          <div><Label required htmlFor="cp1">New password</Label><PasswordInput id="cp1" value={pw} onChange={setPw} /><PasswordStrength pw={pw} /></div>
          <div><Label required htmlFor="cp2">Confirm</Label><PasswordInput id="cp2" value={pw2} onChange={setPw2} /></div>
          <Button className="w-full" loading={busy} onClick={() => run(async () => {
            const pi = passwordIssues(pw);
            if (pi.length) throw new Error(`Password needs ${pi.join(", ")}.`);
            if (pw !== pw2) throw new Error("Passwords do not match.");
            await backend().updatePassword(pw, code);
            toast({ tone: "pass", title: "Password changed" });
            setStep("idle"); setCode(""); setPw(""); setPw2("");
          })}>Update password</Button>
        </div>
      )}
      <FieldError>{err}</FieldError>
    </Card>
  );
}
