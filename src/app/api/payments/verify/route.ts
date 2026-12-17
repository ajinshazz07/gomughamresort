import { NO_STORE, bookingRoute, readBody } from "@/features/bookings/services/booking-api";
import { verifyCheckout, verifyPaymentSchema } from "@/features/payments/services/payments.service";

/**
 * POST /api/payments/verify — the checkout callback. Body: { bookingId, orderId, paymentId, signature }.
 * Answers { status: "confirmed" | "already_confirmed" | "late" | "mismatch" } or { status: "failed", reason }.
 */
export async function POST(request: Request) {
  return bookingRoute(request, { limitKey: "payment-verify", limit: 30 }, async ({ db, userId }) => {
    const body = await readBody(request, verifyPaymentSchema);
    if (!body.ok) return body.response;
    const result = await verifyCheckout(db, userId, body.data);
    return Response.json(result, { headers: NO_STORE });
  });
}
