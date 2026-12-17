import { getBooking } from "@/features/bookings/services/bookings.service";
import { NO_STORE, bookingRoute, jsonError } from "@/features/bookings/services/booking-api";

/** GET /api/bookings/<id or reference> — the caller's own booking (staff: any). Anyone else: 404. */
export async function GET(request: Request, ctx: RouteContext<"/api/bookings/[id]">) {
  return bookingRoute(request, {}, async ({ db }) => {
    const { id } = await ctx.params;
    const booking = await getBooking(db, id);
    if (!booking) return jsonError(404, "Booking not found.");
    return Response.json({ booking }, { headers: NO_STORE });
  });
}
