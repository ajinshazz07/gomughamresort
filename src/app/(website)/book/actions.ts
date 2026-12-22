"use server";

import { z } from "zod";
import { redirect } from "next/navigation";
import { toActionError } from "@/shared/lib/action-error";
import { guestDetailsSchema, holdRequestSchema, type GuestDetails, type HoldRequest } from "@/features/bookings/schemas/schemas";
import { createClient } from "@/server/supabase/server";
import type { Db } from "@/server/supabase/request";
import type { ActionResult } from "@/features/auth/schemas/auth";
import { getCurrentUser } from "@/features/auth/services/session";
import { changeHoldMealPlan, completeBooking, holdBooking } from "@/features/bookings/services/bookings.service";
import { underRateLimit } from "@/server/security/rate-limit";

const SLUG = /^[a-z0-9-]{1,80}$/;

/** The /book address for a search, rebuilt from validated values (it becomes the login `next`). */
function searchPath(v: HoldRequest, roomType?: string, fromRoomPage?: boolean): string {
  const q = new URLSearchParams({ checkIn: v.checkIn, checkOut: v.checkOut, adults: String(v.adults), children: String(v.children), rooms: String(v.rooms) });
  if (roomType && SLUG.test(roomType)) {
    if (fromRoomPage) return `/book/room/${roomType}?${q}`;
    q.set("roomType", roomType);
  }
  return `/book?${q}`;
}

/** Holds the rooms and opens the details page; signed-out guests log in first and come back to the same search. */
export async function startBookingAction(input: HoldRequest, roomType?: string, fromRoomPage?: boolean): Promise<ActionResult> {
  const parsed = holdRequestSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the search details." };
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(searchPath(parsed.data, roomType, fromRoomPage))}`);
  if (!(await underRateLimit(`hold:${user.id}`, 10))) return { ok: false, error: "Too many booking attempts. Try again in a minute." };

  let reference: string;
  try {
    const booking = await holdBooking((await createClient()) as unknown as Db, parsed.data);
    reference = booking.reference;
  } catch (e) {
    return toActionError(e);
  }
  redirect(`/book/${reference}`);
}

export async function completeBookingAction(input: GuestDetails): Promise<ActionResult> {
  const parsed = guestDetailsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Check your details and try again.", fieldErrors: parsed.error.flatten().fieldErrors };
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Sign in to book." };

  let reference: string;
  try {
    const booking = await completeBooking((await createClient()) as unknown as Db, parsed.data);
    reference = booking.reference;
  } catch (e) {
    return toActionError(e);
  }
  // ?pay=1 opens the payment window straight away: the guest pressed "Confirm & Pay".
  redirect(`/my-bookings/${reference}?pay=1`);
}

const mealPlanChangeSchema = z.object({ bookingId: z.guid("Booking not found."), breakfast: z.boolean() });

/** Adds or removes breakfast on a held booking; the price is re-worked by the database. */
export async function changeMealPlanAction(input: z.input<typeof mealPlanChangeSchema>): Promise<ActionResult> {
  const parsed = mealPlanChangeSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check your choice and try again." };
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Sign in to book." };
  if (!(await underRateLimit(`plan:${user.id}`, 20))) return { ok: false, error: "Too many changes. Try again in a minute." };
  try {
    await changeHoldMealPlan((await createClient()) as unknown as Db, parsed.data.bookingId, parsed.data.breakfast ? "breakfast" : "room_only");
  } catch (e) {
    return toActionError(e);
  }
  return { ok: true };
}
