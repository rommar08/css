"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { backend } from "@/lib/supabase";
import { isProfileComplete } from "@/lib/types";
import { useAuth } from "./AuthProvider";
import { AuthLayout } from "./AuthLayout";
import { FullScreenLoader } from "./AppGate";
import { emptyDraft, ProfileFields, toProfileInput, validateProfile, type ProfileErrors } from "./ProfileFields";
import { Button, FieldError } from "@/components/ui";

/** "Complete Your Trainee Profile" gate — required before any lab access. */
export function OnboardingGate() {
  const router = useRouter();
  const { ready, session, profile, refreshProfile, signOut } = useAuth();
  const [draft, setDraft] = useState(emptyDraft(profile));
  const [errors, setErrors] = useState<ProfileErrors & { form?: string }>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!ready) return;
    if (!session) router.replace("/login");
    else if (isProfileComplete(profile)) router.replace("/dashboard");
  }, [ready, session, profile, router]);

  if (!ready || !session) return <FullScreenLoader />;

  const save = async () => {
    const er = validateProfile(draft);
    setErrors(er);
    if (Object.keys(er).length) return;
    setBusy(true);
    try {
      await backend().saveOwnProfile(session.userId, session.email, toProfileInput(draft));
      await refreshProfile();
      router.replace("/dashboard");
    } catch (x) {
      setErrors({ form: (x as Error).message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout wide title="Complete your trainee profile" subtitle="Your Full Name, Age and Level of Knowledge are required before you can access the dashboard, labs and Virtual Computer. Your level adjusts how detailed the guided hints are.">
      <ProfileFields value={draft} onChange={setDraft} errors={errors} />
      <FieldError>{errors.form}</FieldError>
      <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
        <Button variant="ghost" onClick={signOut}>Sign out</Button>
        <Button size="lg" loading={busy} onClick={save}>Save & continue</Button>
      </div>
    </AuthLayout>
  );
}
