import { type EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

// Hardened PKCE Token-Hash / Code Exchange Endpoint with strict same-origin redirect check.
export async function GET(request: NextRequest) {
  const { searchParams, origin, host } = new URL(request.url);
  const token_hash = searchParams.get("token_hash");
  const code = searchParams.get("code");
  const type = searchParams.get("type") as EmailOtpType | null;

  // Prevent open-redirect attacks: keep `next` ONLY when it points to this exact host
  const rawNext = searchParams.get("next") ?? (type === "recovery" ? "/forgot-password?verified=1" : "/dashboard");
  let safeNext = "/dashboard";
  try {
    const parsed = new URL(rawNext, origin);
    if (["http:", "https:"].includes(parsed.protocol) && parsed.host === host && !parsed.pathname.startsWith("//")) {
      safeNext = `${parsed.pathname}${parsed.search}${parsed.hash}`;
    }
  } catch {
    safeNext = "/dashboard";
  }

  try {
    const supabase = await createSupabaseServerClient();
    if (token_hash && type) {
      const { error } = await supabase.auth.verifyOtp({ type, token_hash });
      if (!error) return NextResponse.redirect(new URL(safeNext, origin));
    } else if (code) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) return NextResponse.redirect(new URL(safeNext, origin));
    }
  } catch {
    // Fall through to login error redirect
  }

  return NextResponse.redirect(new URL("/login?error=verification_failed", origin));
}
