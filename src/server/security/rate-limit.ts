import "server-only";
import { createAdminClient } from "@/server/supabase/admin";

/**
 * The caller's address as the hosting proxy saw it. x-real-ip and the last x-forwarded-for hop are
 * written by the proxy; earlier x-forwarded-for values come from the client and are ignored.
 */
export function clientAddress(headers: Headers): string {
  const real = headers.get("x-real-ip")?.trim();
  const lastHop = headers.get("x-forwarded-for")?.split(",").at(-1)?.trim();
  return (real || lastHop || "unknown").slice(0, 100);
}

/** Counts one hit for `key`; false once more than `max` hits fall in the current window. */
export async function underRateLimit(key: string, max: number, windowSeconds = 60): Promise<boolean> {
  const { data, error } = await createAdminClient().rpc("hit_rate_limit", { p_key: key, p_max: max, p_window_seconds: windowSeconds });
  if (error) {
    // The database refuses anything unsafe on its own; if the limiter fails, serve the request rather than block guests.
    console.error("rate limit check failed", error.message);
    return true;
  }
  return data;
}
