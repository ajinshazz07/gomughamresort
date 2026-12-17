import { NO_STORE, bookingRoute, readBody } from "@/features/bookings/services/booking-api";
import { paymentOrderSchema, startPayment } from "@/features/payments/services/payments.service";

/** POST /api/payments/order — opens checkout for the caller's booking waiting for payment. Body: { bookingId }. */
export async function POST(request: Request) {
  return bookingRoute(request, { limitKey: "payment", limit: 20 }, async ({ db, userId }) => {
    const body = await readBody(request, paymentOrderSchema);
    if (!body.ok) return body.response;
    const order = await startPayment(db, userId, body.data.bookingId);
    return Response.json(order, { headers: NO_STORE });
  });
}
