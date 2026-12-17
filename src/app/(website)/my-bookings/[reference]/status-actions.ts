"use server";

import { z } from "zod";
import { createClient } from "@/server/supabase/server";
import type { Db } from "@/server/supabase/request";
import { underRateLimit } from "@/server/security/rate-limit";
import { getCurrentUser } from "@/features/auth/services/session";
import type { Snapshot } from "@/features/bookings/lib/progress";
import { getBookingSnapshot } from "@/features/bookings/services/booking-progress.service";

/** What the booking page asks every few seconds while it waits for a payment or a refund. Null when it can't say. */
export async function bookingSnapshotAction(bookingId: string): Promise<Snapshot | null> {
  if (!z.guid().safeParse(bookingId).success) return null;
  const user = await getCurrentUser();
  if (!user) return null;
  // The page polls about 15 times a minute; 40 leaves room for several open tabs.
  if (!(await underRateLimit(`booking-status:${user.id}`, 40))) return null;
  try {
    return await getBookingSnapshot((await createClient()) as unknown as Db, bookingId);
  } catch {
    return null;
  }
}
