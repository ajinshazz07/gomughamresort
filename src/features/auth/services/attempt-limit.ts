import "server-only";
import { createHash } from "node:crypto";
import { isIPv6 } from "node:net";
import { headers } from "next/headers";
import { clientAddress, underRateLimit } from "@/server/security/rate-limit";

/*
 * Limits on sign-in, sign-up and reset emails sent through this website. There is deliberately no limit on an
 * account from everywhere at once: anyone could use it to lock the owner out.
 */
export const TOO_MANY_ATTEMPTS = "Too many attempts. Please wait a few minutes and try again.";
const QUARTER_HOUR = 900;
const HOUR = 3600;

/** One home or phone gets a whole IPv6 /64, so its addresses count as one. */
export function networkOf(address: string): string {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address)?.[1];
  if (mapped) return mapped;
  if (!isIPv6(address)) return address;
  const [head, tail] = address.toLowerCase().split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const groups = tail === undefined ? left : [...left, ...Array<string>(Math.max(0, 8 - left.length - right.length)).fill("0"), ...right];
  return groups.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, "")).join(":");
}

const network = async () => networkOf(clientAddress(await headers()));
/** The limiter's table must not become a list of guests' email addresses. */
const hashed = (email: string) => createHash("sha256").update(email.trim().toLowerCase()).digest("hex").slice(0, 32);

async function allOf(...checks: Promise<boolean>[]): Promise<boolean> {
  return (await Promise.all(checks)).every(Boolean);
}

export async function signInAllowed(email: string): Promise<boolean> {
  const from = await network();
  return allOf(underRateLimit(`login:net:${from}`, 30, QUARTER_HOUR), underRateLimit(`login:acct:${hashed(email)}:${from}`, 8, QUARTER_HOUR));
}

export async function signUpAllowed(): Promise<boolean> {
  return underRateLimit(`signup:net:${await network()}`, 10, HOUR);
}

export async function resetAllowed(email: string): Promise<boolean> {
  return allOf(underRateLimit(`reset:net:${await network()}`, 10, HOUR), underRateLimit(`reset:acct:${hashed(email)}`, 5, HOUR));
}
