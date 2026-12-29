"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { backend, BackendError } from "@/lib/supabase";
import { useAuth } from "./AuthProvider";
import { AuthLayout } from "./AuthLayout";
import { PasswordInput } from "./ProfileFields";
import { Button, FieldError, Input, Label } from "@/components/ui";
import { isProfileComplete } from "@/lib/types";

function sanitizeNext(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return "/dashboard";
  return raw;
}

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = sanitizeNext(params.get("next"));
  const { ready, session, profile, refreshProfile } = useAuth();
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [err, setErr] = useState(params.get("error") ? "Verification link expired or invalid. Please request a new code." : "");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (ready && session) router.replace(isProfileComplete(profile) ? next : "/onboarding");
  }, [ready, session, profile, next, router]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    setBusy(true);
    try {
      await backend().signIn(email.trim().toLowerCase(), pw);
      const p = await refreshProfile();
      router.replace(isProfileComplete(p) ? next : "/onboarding");
    } catch (x) {
      const be = x as BackendError;
      if (be.code === "email_not_confirmed") {
        await backend().resendSignupOtp(email.trim().toLowerCase()).catch(() => {});
        router.push(`/verify?email=${encodeURIComponent(email.trim().toLowerCase())}`);
        return;
      }
      setErr(be.code === "invalid_credentials" ? "Incorrect e-mail or password." : be.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout
      title="Sign in"
      subtitle="Access your CSS NC II training labs and assessments."
      footer={
        <>
          New trainee? <Link className="font-medium text-accent" href="/register">Create an account</Link>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-4">
        <div>
          <Label required htmlFor="email">E-mail</Label>
          <Input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </div>
        <div>
          <Label required htmlFor="pw" hint={<Link href="/forgot-password" className="text-accent">Forgot password?</Link>}>Password</Label>
          <PasswordInput id="pw" value={pw} onChange={setPw} autoComplete="current-password" />
        </div>
        <FieldError>{err}</FieldError>
        <Button type="submit" className="w-full" size="lg" loading={busy}>Sign in</Button>
      </form>
    </AuthLayout>
  );
}
