import { guestDetailsSchema } from "@/lib/bookings/schemas";
import { completeBooking } from "@/services/bookings/bookings.service";
import { NO_STORE, bookingRoute, readBody } from "@/services/bookings/booking-api";

/** POST /api/bookings — the guest's details for a held booking. Body: { bookingId, guestName, guestEmail, guestPhone, specialRequests? }. */
export async function POST(request: Request) {
  return bookingRoute(request, { limitKey: "booking", limit: 20 }, async ({ db }) => {
    const body = await readBody(request, guestDetailsSchema);
    if (!body.ok) return body.response;
    const booking = await completeBooking(db, body.data);
    return Response.json({ booking }, { headers: NO_STORE });
  });
}
