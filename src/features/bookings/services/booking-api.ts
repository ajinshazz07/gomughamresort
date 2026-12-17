import "server-only";
import type { ZodType } from "zod";
import { getRequestSupabase, type Db } from "@/server/supabase/request";
import { clientAddress, underRateLimit } from "@/server/security/rate-limit";
import { BookingError } from "./bookings.service";

export const NO_STORE = { "Cache-Control": "no-store" };

export function jsonError(status: number, error: string, extra: Record<string, string> = {}) {
  return Response.json({ error }, { status, headers: { ...NO_STORE, ...extra } });
}

type Handler = (ctx: { db: Db; userId: string }) => Promise<Response>;

/**
 * Shared shell of the booking routes: who is calling (cookie or Bearer), the rate limit, and the error
 * mapping. Booking functions' messages pass through; unexpected errors become a generic 500.
 */
export async function bookingRoute(request: Request, opts: { limitKey?: string; limit?: number }, handler: Handler): Promise<Response> {
  try {
    const { db, userId } = await getRequestSupabase(request);
    if (!userId) return jsonError(401, "Sign in to book.");
    if (opts.limitKey) {
      const max = opts.limit ?? 10;
      const ok = (await underRateLimit(`${opts.limitKey}:${userId}`, max)) &&
        (await underRateLimit(`${opts.limitKey}-ip:${clientAddress(request.headers)}`, max * 6));
      if (!ok) return jsonError(429, "Too many booking attempts. Try again in a minute.", { "Retry-After": "60" });
    }
    return await handler({ db, userId });
  } catch (e) {
    if (e instanceof BookingError) return jsonError(e.status, e.message);
    console.error(e);
    return jsonError(500, "Something went wrong. Please try again.");
  }
}

/** Reads and validates a JSON body; the first problem is the message. */
export async function readBody<T>(request: Request, schema: ZodType<T>): Promise<{ ok: true; data: T } | { ok: false; response: Response }> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return { ok: false, response: jsonError(400, "Send the booking details as JSON.") };
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return { ok: false, response: jsonError(400, parsed.error.issues[0]?.message ?? "Check the booking details.") };
  return { ok: true, data: parsed.data };
}
