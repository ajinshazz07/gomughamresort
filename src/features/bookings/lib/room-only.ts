import type { AvailabilityOffer } from "@/features/availability/services/availability.service";

/**
 * The offer to show for one room type: its Room only plan. Breakfast is not sold as a separate plan on the website; it is
 * added later, on the checkout page. A room type with no Room only plan falls back to its cheapest plan, so it is never hidden.
 */
export function pickRoomOnlyOffer(offers: AvailabilityOffer[]): AvailabilityOffer | undefined {
  const byPrice = [...offers].sort((a, b) => a.totalMinor - b.totalMinor);
  return byPrice.find((o) => o.mealPlan === "room_only") ?? byPrice[0];
}

/** The price per night to show, in whole rupees (minor units are paise): the stay total spread over its nights. */
export function perNightMinor(offer: Pick<AvailabilityOffer, "totalMinor" | "nights">): number {
  return Math.round(offer.totalMinor / Math.max(1, offer.nights) / 100) * 100;
}
