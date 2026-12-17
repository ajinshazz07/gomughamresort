import { NextResponse, type NextRequest } from "next/server";
import { publicEnv } from "@/shared/lib/env";
import { createClient } from "@/server/supabase/server";
import { safeRedirectPath } from "@/shared/lib/safe-redirect";

/**
 * Exchanges the one-time code from email links (confirm signup, reset password) for a session.
 * Redirects are built from NEXT_PUBLIC_SITE_URL, the address the email link was made for: behind some hosts'
 * proxies (Hostinger) the request's own origin is the internal address (0.0.0.0:3000), not the public site.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const origin = publicEnv().NEXT_PUBLIC_SITE_URL;
  const code = searchParams.get("code");
  const next = safeRedirectPath(searchParams.get("next"), "/my-bookings");

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(next, origin));
  }
  return NextResponse.redirect(new URL("/login?error=link", origin));
}
