import type { NextRequest } from "next/server";
import { UserFacingError } from "@/lib/action-error";
import { createAdminClient } from "@/lib/supabase/admin";
import { availabilityQuerySchema } from "@/lib/rooms/schemas";
import { searchAvailability } from "@/services/pricing/availability.service";

const LIMIT = 60; // searches per minute per address
const NO_STORE = { "Cache-Control": "no-store" };

/**
 * The caller's address as the hosting proxy saw it. x-real-ip and the last x-forwarded-for hop are
 * written by the proxy; earlier x-forwarded-for values come from the client and are ignored.
 */
function clientAddress(request: NextRequest): string {
  const real = request.headers.get("x-real-ip")?.trim();
  const lastHop = request.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim();
  return (real || lastHop || "unknown").slice(0, 100);
}

async function allowed(address: string): Promise<boolean> {
  const { data, error } = await createAdminClient().rpc("hit_rate_limit", { p_key: `availability:${address}`, p_max: LIMIT, p_window_seconds: 60 });
  if (error) {
    // Searching is read-only: if the limiter itself fails, serve the search rather than block guests.
    console.error("rate limit check failed", error.message);
    return true;
  }
  return data;
}

/** GET /api/availability?checkIn=YYYY-MM-DD&checkOut=YYYY-MM-DD&adults=2&children=0&rooms=1 (public, spec §8). */
export async function GET(request: NextRequest) {
  if (!(await allowed(clientAddress(request)))) {
    return Response.json({ error: "Too many searches. Try again in a minute." }, { status: 429, headers: { ...NO_STORE, "Retry-After": "60" } });
  }

  const parsed = availabilityQuerySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!parsed.success) {
    return Response.json({ error: parsed.error.issues[0]?.message ?? "Check the search details." }, { status: 400, headers: NO_STORE });
  }

  try {
    const offers = await searchAvailability(parsed.data);
    return Response.json({ offers }, { headers: NO_STORE });
  } catch (e) {
    if (e instanceof UserFacingError) return Response.json({ error: e.message }, { status: 400, headers: NO_STORE });
    console.error(e);
    return Response.json({ error: "Something went wrong. Please try again." }, { status: 500, headers: NO_STORE });
  }
}
