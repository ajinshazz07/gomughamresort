import type { Database } from "@/types/database";

export type BookingStatus = Database["public"]["Enums"]["booking_status"];

export const BOOKING_STATUSES: BookingStatus[] = ["hold", "pending_payment", "confirmed", "cancelled", "failed", "expired", "checked_in", "checked_out"];

export const BOOKING_STATUS_LABELS: Record<BookingStatus, string> = {
  hold: "Held",
  pending_payment: "Waiting for payment",
  confirmed: "Confirmed",
  cancelled: "Cancelled",
  failed: "Payment failed",
  expired: "Expired",
  checked_in: "Checked in",
  checked_out: "Checked out",
};

/** Guests may cancel online only before the booking is confirmed (plan assumption; refund rules come in Phase 5). */
export function guestCanCancel(status: BookingStatus): boolean {
  return status === "hold" || status === "pending_payment";
}
