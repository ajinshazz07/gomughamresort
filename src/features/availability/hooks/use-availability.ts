"use client";

import { useQuery } from "@tanstack/react-query";
import type { AvailabilityOffer } from "@/features/availability/services/availability.service";
import type { Search } from "@/features/website/lib/search-params";

const FALLBACK_MESSAGE = "Could not check availability. Please try again.";

/** A failed availability request. `status` is the HTTP status, or undefined when the request never got an answer. */
export class AvailabilityError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
    this.name = "AvailabilityError";
  }
}

export const availabilityKeys = {
  all: ["availability"] as const,
  search: (s: Search) => [...availabilityKeys.all, s.checkIn, s.checkOut, s.adults, s.children, s.rooms] as const,
};

async function fetchOffers(s: Search, signal: AbortSignal): Promise<AvailabilityOffer[]> {
  const qs = `checkIn=${s.checkIn}&checkOut=${s.checkOut}&adults=${s.adults}&children=${s.children}&rooms=${s.rooms}`;
  let res: Response;
  try {
    res = await fetch(`/api/availability?${qs}`, { cache: "no-store", signal });
  } catch (e) {
    if (signal.aborted) throw e;
    throw new AvailabilityError(FALLBACK_MESSAGE);
  }
  const body = (await res.json().catch(() => ({}))) as { offers?: AvailabilityOffer[]; error?: string };
  if (!res.ok || !body.offers) throw new AvailabilityError(body.error ?? FALLBACK_MESSAGE, res.status);
  return body.offers;
}

/** Try again after a network problem or a server error, but not when the server has answered "no" (bad dates, too many searches). */
export function shouldRetry(failureCount: number, error: unknown): boolean {
  if (failureCount >= 2) return false;
  return !(error instanceof AvailabilityError && error.status !== undefined && error.status < 500);
}

/**
 * Live offers for one search. Every room card asks with the same key, so the page makes one request.
 * These prices are for display only: the server checks availability and price again when a room is held.
 */
export function useAvailability(search: Search | null) {
  return useQuery<AvailabilityOffer[], Error>({
    queryKey: search ? availabilityKeys.search(search) : availabilityKeys.all,
    queryFn: ({ signal }) => fetchOffers(search as Search, signal),
    enabled: search !== null,
    retry: shouldRetry,
  });
}
