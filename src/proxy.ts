import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy-session";

/**
 * Refreshes the Supabase session and sends signed-out visitors to the right login page.
 * Only checks "is anyone signed in": role and permission checks happen in server layouts,
 * actions and route handlers, because the proxy is not a security boundary on its own.
 */
export async function proxy(request: NextRequest) {
  const { response, user } = await updateSession(request);
  const { pathname, search } = request.nextUrl;

  if (!user && (pathname === "/my-bookings" || pathname.startsWith("/my-bookings/"))) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = `?next=${encodeURIComponent(pathname + search)}`;
    return NextResponse.redirect(url);
  }

  if (!user && pathname.startsWith("/admin") && pathname !== "/admin/login") {
    const url = request.nextUrl.clone();
    url.pathname = "/admin/login";
    url.search = "";
    return NextResponse.redirect(url);
  }

  return response;
}

export const config = {
  matcher: [
    // Skip static files, images and provider webhooks (they carry no user session).
    "/((?!_next/static|_next/image|favicon.ico|api/payments/webhook|api/ota/webhook|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico)$).*)",
  ],
};
