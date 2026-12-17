import { NO_STORE } from "@/features/bookings/services/booking-api";
import { handleWebhook } from "@/features/payments/services/payments.service";

/**
 * POST /api/payments/webhook — Razorpay events. No session and no per-user rate limit: the signature over the
 * raw body is the only credential, so the body is read as text before anything else.
 */
export async function POST(request: Request) {
  const rawBody = await request.text();
  try {
    const { status, outcome } = await handleWebhook(
      rawBody,
      request.headers.get("x-razorpay-signature"),
      request.headers.get("x-razorpay-event-id"),
    );
    return Response.json({ outcome }, { status, headers: NO_STORE });
  } catch (e) {
    console.error("payment webhook failed", e instanceof Error ? e.message : "unknown error");
    return Response.json({ outcome: "error" }, { status: 500, headers: NO_STORE });
  }
}
