import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// Next.js 16 Server Proxy:
// 1. Applies strict HTTP security headers (CSP, X-Frame-Options, nosniff, Permissions-Policy).
// 2. Cryptographically verifies JWT with Supabase Auth (`getUser()`, never `getSession()`).
// 3. Server-enforces Authentication, Email Confirmation, Trainee Profile Gate, and `/admin` RBAC.

const PROTECTED_PREFIXES = [
  "/dashboard",
  "/coc1",
  "/coc2",
  "/coc3",
  "/coc4",
  "/virtual-computer",
  "/account",
  "/admin",
];

function applySecurityHeaders(res: NextResponse): NextResponse {
  const csp = [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob:",
    "connect-src 'self' https://*.supabase.co wss://*.supabase.co",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join("; ");

  res.headers.set("Content-Security-Policy", csp);
  res.headers.set("X-Frame-Options", "DENY");
  res.headers.set("X-Content-Type-Options", "nosniff");
  res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  res.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  return res;
}

function safeNextPath(pathname: string, search: string): string {
  const full = `${pathname}${search}`;
  return full.startsWith("/") && !full.startsWith("//") ? full : "/dashboard";
}

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    return applySecurityHeaders(response);
  }

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, {
            ...options,
            sameSite: "lax",
            secure: process.env.NODE_ENV === "production",
            path: "/",
          }),
        );
      },
    },
  });

  const { pathname, search } = request.nextUrl;
  const isProtected = PROTECTED_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  const isOnboarding = pathname === "/onboarding" || pathname.startsWith("/onboarding/");

  // Verify token cryptographically against Supabase Auth server
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    if (isProtected || isOnboarding) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = "/login";
      loginUrl.search = `?next=${encodeURIComponent(safeNextPath(pathname, search))}`;
      return applySecurityHeaders(NextResponse.redirect(loginUrl));
    }
    return applySecurityHeaders(response);
  }

  // Enforce confirmed email before granting access to protected routes
  if (!user.email_confirmed_at && (isProtected || isOnboarding)) {
    const verifyUrl = request.nextUrl.clone();
    verifyUrl.pathname = "/verify";
    verifyUrl.search = `?email=${encodeURIComponent(user.email ?? "")}`;
    return applySecurityHeaders(NextResponse.redirect(verifyUrl));
  }

  if (isProtected || isOnboarding) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("full_name, age, knowledge_level, role, account_status")
      .eq("id", user.id)
      .maybeSingle();

    const profileComplete = Boolean(
      profile &&
      typeof profile.full_name === "string" &&
      profile.full_name.trim().length >= 2 &&
      typeof profile.age === "number" &&
      profile.age >= 15 &&
      profile.age <= 80 &&
      profile.knowledge_level,
    );

    // Server-enforced Trainee Profile Onboarding Gate
    if (!profileComplete && isProtected) {
      const obUrl = request.nextUrl.clone();
      obUrl.pathname = "/onboarding";
      obUrl.search = "";
      return applySecurityHeaders(NextResponse.redirect(obUrl));
    }

    if (profileComplete && isOnboarding) {
      const dashUrl = request.nextUrl.clone();
      dashUrl.pathname = "/dashboard";
      dashUrl.search = "";
      return applySecurityHeaders(NextResponse.redirect(dashUrl));
    }

    // Server-enforced Admin RBAC
    if (pathname === "/admin" || pathname.startsWith("/admin/")) {
      if (!profile || profile.role !== "admin" || profile.account_status !== "active") {
        const dashUrl = request.nextUrl.clone();
        dashUrl.pathname = "/dashboard";
        dashUrl.search = "";
        return applySecurityHeaders(NextResponse.redirect(dashUrl));
      }
    }
  }

  return applySecurityHeaders(response);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
