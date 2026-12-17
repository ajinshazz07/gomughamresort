"use server";

import { refresh } from "next/cache";
import { toActionError } from "@/shared/lib/action-error";
import { createClient } from "@/server/supabase/server";
import type { Db } from "@/server/supabase/request";
import type { ActionResult } from "@/features/auth/schemas/auth";
import { getCurrentUser } from "@/features/auth/services/session";
import { cancelOwnBooking, getBooking } from "@/features/bookings/services/bookings.service";

/** A guest cancels their own booking (allowed before it is confirmed; the database checks the status). */
export async function cancelMyBookingAction(bookingId: string): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Sign in to manage your bookings." };
  try {
    const db = (await createClient()) as unknown as Db;
    // Only the guest's own booking, even for a staff account (staff cancel from the admin panel, with an audit row).
    const booking = await getBooking(db, bookingId, { ownerId: user.id });
    if (!booking) return { ok: false, error: "Booking not found." };
    await cancelOwnBooking(db, booking.id, "Cancelled by the guest online");
  } catch (e) {
    return toActionError(e);
  }
  refresh();
  return { ok: true, message: "Your booking is cancelled." };
}
