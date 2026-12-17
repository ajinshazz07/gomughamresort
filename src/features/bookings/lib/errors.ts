/**
 * Booking functions raise these SQLSTATEs with messages written for guests (see the Phase 4 migrations):
 * 22023 bad input, KR001 sold out, KR002 wrong status, KR003 too many open bookings, 42501 not allowed,
 * KR004 a payment that doesn't match its booking, KR005 more than is left to refund (Phase 5).
 * Anything else is unexpected and must not reach the guest.
 */
export function bookingErrorFor(e: { code?: string; message: string }): { status: number; message: string } | null {
  switch (e.code) {
    case "22023":
      return { status: 400, message: e.message };
    case "KR001":
    case "KR002":
    case "KR004":
    case "KR005":
      return { status: 409, message: e.message };
    case "KR003":
      return { status: 429, message: e.message };
    case "42501":
      // Someone else's booking: say "not found", never "forbidden", so ids can't be probed.
      return { status: e.message === "Booking not found." ? 404 : 403, message: e.message };
    default:
      return null;
  }
}
