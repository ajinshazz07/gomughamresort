import { NextResponse, type NextRequest } from "next/server";
import { publicEnv } from "@/shared/lib/env";
import { contentSecurityPolicy } from "@/server/security/csp";
import { isMissingPage } from "@/server/routing/missing-page";
import { updateSession } from "@/server/supabase/proxy-session";

const CSP = "Content-Security-Policy";

/** Gives each request its own script nonce: Next reads it from the request header, the browser from the response's. */
export async function proxy(request: NextRequest) {
  const csp = contentSecurityPolicy({
    supabaseOrigin: new URL(publicEnv().NEXT_PUBLIC_SUPABASE_URL).origin,
    dev: process.env.NODE_ENV !== "production",
    nonce: btoa(crypto.randomUUID()),
  });
  request.headers.set(CSP, csp);
  const response = await route(request);
  response.headers.set(CSP, csp);
  return response;
}

/**
 * Refreshes the Supabase session and sends signed-out visitors to the right login page.
 * Only checks "is anyone signed in": role and permission checks happen in server layouts,
 * actions and route handlers, because the proxy is not a security boundary on its own.
 */
async function route(request: NextRequest): Promise<NextResponse> {
  const { response, user } = await updateSession(request);
  const { pathname, search } = request.nextUrl;

  if (!user && (pathname === "/account" || pathname === "/my-bookings" || pathname.startsWith("/my-bookings/"))) {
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

  if ((request.method === "GET" || request.method === "HEAD") && (await isMissingPage(pathname))) {
    // An address no route matches: the router answers it with a real 404 before anything is sent.
    const missing = NextResponse.rewrite(new URL("/_missing/page", request.url), { request });
    response.cookies.getAll().forEach((cookie) => missing.cookies.set(cookie));
    return missing;
  }

  return response;
}

export const config = {
  matcher: [
    // Skip static files, images, provider webhooks and the OTA worker (they carry no user session).
    "/((?!_next/static|_next/image|favicon.ico|api/payments/webhook|api/ota/webhook|api/ota/worker|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico)$).*)",
  ],
};
