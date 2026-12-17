import type { Db } from "@/server/supabase/request";
import { summarisePayments, summariseRefunds, type Snapshot } from "@/features/bookings/lib/progress";
import type { BookingStatus } from "@/features/bookings/lib/status";

/**
 * The booking's status, payment and refund in one small read, as the signed-in guest. RLS lets a guest see only their own
 * rows, so someone else's booking id gives null. The Razorpay webhook writes these rows; this only reads them.
 */
export async function getBookingSnapshot(db: Db, bookingId: string): Promise<Snapshot | null> {
  const { data: booking, error } = await db.from("bookings").select("status").eq("id", bookingId).maybeSingle();
  if (error) throw new Error(`booking status lookup failed: ${error.message}`);
  if (!booking) return null;

  const { data: payments, error: payError } = await db.from("payments").select("id, status").eq("booking_id", bookingId);
  if (payError) throw new Error(`payment status lookup failed: ${payError.message}`);
  const rows = payments ?? [];

  let refundStatuses: string[] = [];
  if (rows.length) {
    const { data: refunds, error: refundError } = await db.from("refunds").select("status").in("payment_id", rows.map((p) => p.id));
    if (refundError) throw new Error(`refund status lookup failed: ${refundError.message}`);
    refundStatuses = (refunds ?? []).map((r) => r.status);
  }

  return {
    status: booking.status as BookingStatus,
    payment: summarisePayments(rows.map((p) => p.status)),
    refund: summariseRefunds(refundStatuses),
  };
}
