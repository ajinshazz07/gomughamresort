import { holdRequestSchema } from "@/features/bookings/schemas/schemas";
import { holdBooking } from "@/features/bookings/services/bookings.service";
import { NO_STORE, bookingRoute, readBody } from "@/features/bookings/services/booking-api";

/** POST /api/bookings/hold — holds rooms for 15 minutes. Body: { ratePlanId, checkIn, checkOut, adults, children?, rooms? }. */
export async function POST(request: Request) {
  return bookingRoute(request, { limitKey: "hold", limit: 10 }, async ({ db }) => {
    const body = await readBody(request, holdRequestSchema);
    if (!body.ok) return body.response;
    const booking = await holdBooking(db, body.data);
    return Response.json({ booking }, { status: 201, headers: NO_STORE });
  });
}
