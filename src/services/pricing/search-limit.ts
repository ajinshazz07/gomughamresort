import "server-only";
import { clientAddress, underRateLimit } from "@/services/security/rate-limit";

const SEARCHES_PER_MINUTE = 60;

/** One limit for /api/availability and the /book page: 60 searches a minute per address. */
export function searchAllowed(headers: Headers): Promise<boolean> {
  return underRateLimit(`availability:${clientAddress(headers)}`, SEARCHES_PER_MINUTE);
}

export const TOO_MANY_SEARCHES = "Too many searches. Try again in a minute.";
