import "server-only";
import { createAdminClient } from "@/server/supabase/admin";
import { UserFacingError } from "@/shared/lib/action-error";
import type { MealPlan } from "@/features/rooms/lib/meal-plans";
import { availabilityQuerySchema, type AvailabilityQuery } from "@/features/rooms/schemas/schemas";

export type AvailabilityOffer = {
  roomTypeId: string;
  roomTypeName: string;
  roomTypeSlug: string;
  ratePlanId: string;
  ratePlanName: string;
  mealPlan: MealPlan;
  nights: number;
  roomsLeft: number;
  subtotalMinor: number;
  taxMinor: number;
  totalMinor: number;
  currency: "INR";
};

/**
 * Prices and availability are calculated in the database (public.search_availability), the one place
 * Phase 4's booking engine will also use. Not cached: inventory changes must show at once.
 * Only the server may call it (the API route rate-limits first), so it runs as the service role.
 */
export async function searchAvailability(query: AvailabilityQuery): Promise<AvailabilityOffer[]> {
  const q = availabilityQuerySchema.parse(query);
  const { data, error } = await createAdminClient().rpc("search_availability", {
    p_check_in: q.checkIn,
    p_check_out: q.checkOut,
    p_adults: q.adults,
    p_children: q.children,
    p_rooms: q.rooms,
  });
  if (error?.code === "22023") throw new UserFacingError(error.message);
  if (error) throw error;
  return data.map((o) => ({
    roomTypeId: o.room_type_id,
    roomTypeName: o.room_type_name,
    roomTypeSlug: o.room_type_slug,
    ratePlanId: o.rate_plan_id,
    ratePlanName: o.rate_plan_name,
    mealPlan: o.meal_plan,
    nights: o.nights,
    roomsLeft: o.rooms_left,
    subtotalMinor: Number(o.subtotal_minor),
    taxMinor: Number(o.tax_minor),
    totalMinor: Number(o.total_minor),
    currency: "INR",
  }));
}
