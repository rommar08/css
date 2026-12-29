"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { backend, BackendError } from "@/lib/supabase";
import { AuthLayout } from "./AuthLayout";
import { emptyDraft, passwordIssues, PasswordInput, PasswordStrength, ProfileFields, toProfileInput, validateProfile, type ProfileErrors } from "./ProfileFields";
import { Button, FieldError, Input, Label } from "@/components/ui";

export function RegisterForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [draft, setDraft] = useState(emptyDraft());
  const [errors, setErrors] = useState<ProfileErrors & { email?: string; pw?: string; pw2?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const er: typeof errors = validateProfile(draft);
    if (!/^\S+@\S+\.\S+$/.test(email)) er.email = "Enter a valid e-mail address.";
    const pi = passwordIssues(pw);
    if (pi.length) er.pw = `Password needs ${pi.join(", ")}.`;
    if (pw !== pw2) er.pw2 = "Passwords do not match.";
    setErrors(er);
    if (Object.keys(er).length) return;
    setBusy(true);
    try {
      await backend().signUp(email.trim().toLowerCase(), pw, toProfileInput(draft));
      router.push(`/verify?email=${encodeURIComponent(email.trim().toLowerCase())}`);
    } catch (x) {
      setErrors({ form: (x as BackendError).message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout wide title="Create your trainee account" subtitle="Fields marked * are required before you can access the labs. A 6-digit verification code will be sent to your e-mail." footer={<>Already registered? <Link className="font-medium text-accent" href="/login">Sign in</Link></>}>
      <form onSubmit={submit} className="space-y-5">
        <fieldset className="grid gap-3 sm:grid-cols-3">
          <legend className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted">Account credentials</legend>
          <div className="sm:col-span-3">
            <Label required htmlFor="r-email">E-mail</Label>
            <Input id="r-email" type="email" autoComplete="email" value={email} invalid={!!errors.email} onChange={(e) => setEmail(e.target.value)} />
            <FieldError>{errors.email}</FieldError>
          </div>
          <div className="sm:col-span-2 sm:col-start-1">
            <Label required htmlFor="r-pw">Password</Label>
            <PasswordInput id="r-pw" value={pw} onChange={setPw} invalid={!!errors.pw} />
            <PasswordStrength pw={pw} />
            <FieldError>{errors.pw}</FieldError>
          </div>
          <div>
            <Label required htmlFor="r-pw2">Confirm</Label>
            <PasswordInput id="r-pw2" value={pw2} onChange={setPw2} invalid={!!errors.pw2} />
            <FieldError>{errors.pw2}</FieldError>
          </div>
        </fieldset>
        <div className="border-t border-line pt-5">
          <ProfileFields value={draft} onChange={setDraft} errors={errors} />
        </div>
        <FieldError>{errors.form}</FieldError>
        <Button type="submit" size="lg" className="w-full" loading={busy}>Register & send verification code</Button>
      </form>
    </AuthLayout>
  );
}
