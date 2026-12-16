"use client";
import { useEffect, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import { useAuth } from "./AuthProvider";
import { isProfileComplete } from "@/lib/types";
import { Button, Spinner } from "@/components/ui";

export function FullScreenLoader({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="grid min-h-dvh place-items-center bg-canvas">
      <Spinner label={label} />
    </div>
  );
}

/**
 * Login gate + "Complete Your Trainee Profile" gate.
 * - no session            → /login
 * - incomplete profile    → /onboarding
 * - suspended account     → blocked screen
 * - requireAdmin && !admin → blocked screen
 */
export function AppGate({ children, requireAdmin }: { children: ReactNode; requireAdmin?: boolean }) {
  const { ready, session, profile, isAdmin, signOut } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  const complete = isProfileComplete(profile);
  useEffect(() => {
    if (!ready) return;
    if (!session) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
    else if (!complete) router.replace("/onboarding");
  }, [ready, session, complete, router, pathname]);

  if (!ready || !session || !complete) return <FullScreenLoader label={!ready ? "Checking session…" : "Redirecting…"} />;

  if (profile?.account_status === "suspended")
    return (
      <Blocked title="Account suspended" body="Your trainee account has been suspended by an administrator. Please contact your assessor or training center.">
        <Button variant="secondary" onClick={signOut}>
          Sign out
        </Button>
      </Blocked>
    );

  if (requireAdmin && !isAdmin)
    return (
      <Blocked title="Admin access required" body="The Admin Control Panel is restricted to Assessors / Administrators.">
        <Button variant="secondary" onClick={() => router.push("/dashboard")}>
          Back to dashboard
        </Button>
      </Blocked>
    );

  return <>{children}</>;
}

function Blocked({ title, body, children }: { title: string; body: string; children?: ReactNode }) {
  return (
    <div className="grid min-h-[60vh] place-items-center p-6">
      <div className="max-w-md rounded-lg border border-line bg-white p-6 text-center elev-2">
        <ShieldAlert className="mx-auto text-fault" />
        <h1 className="mt-3 text-base font-semibold">{title}</h1>
        <p className="mt-1 text-sm text-muted">{body}</p>
        <div className="mt-4 flex justify-center gap-2">{children}</div>
      </div>
    </div>
  );
}
