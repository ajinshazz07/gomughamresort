import { createHmac, randomUUID } from "node:crypto";
import type { APIRequestContext } from "@playwright/test";
import { completeViaApi, createTestCustomerSession, holdViaApi } from "./bookings";
import { createTestRoomType, resortDate, shortId } from "./rooms";
import { serviceClient } from "./supabase-admin";

// The fake provider's secrets (paymentEnv defaults when PAYMENT_PROVIDER=fake).
const FAKE_KEY_SECRET = "fake_key_secret";
const FAKE_WEBHOOK_SECRET = "fake_webhook_secret";

const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

/** A new customer with a booking waiting for payment (2 nights at ₹6,500: total ₹13,650). */
export async function createPendingBooking(request: APIRequestContext) {
  const rt = await createTestRoomType({ rooms: 1, priceMinor: 650000 });
  const me = await createTestCustomerSession();
  const held = await holdViaApi(request, me.accessToken, {
    ratePlanId: rt.ratePlanId, checkIn: resortDate(5), checkOut: resortDate(7), adults: 2, children: 0, rooms: 1,
  });
  if (held.status() !== 201) throw new Error(`hold failed: ${held.status()} ${await held.text()}`);
  const { booking } = await held.json();
  const guestEmail = `pay+${shortId()}${Date.now()}@example.test`;
  const done = await completeViaApi(request, me.accessToken, {
    bookingId: booking.id, guestName: "Ann Mary", guestEmail, guestPhone: "+91 98470 11111", specialRequests: "",
  });
  if (done.status() !== 200) throw new Error(`complete failed: ${done.status()} ${await done.text()}`);
  return { me, booking: (await done.json()).booking as { id: string; reference: string; totalMinor: number }, guestEmail };
}

export function orderViaApi(request: APIRequestContext, token: string | null, bookingId: string) {
  return request.post("/api/payments/order", { headers: token ? bearer(token) : {}, data: { bookingId } });
}

export function verifyViaApi(request: APIRequestContext, token: string | null, body: Record<string, string>) {
  return request.post("/api/payments/verify", { headers: token ? bearer(token) : {}, data: body });
}

/** The fake provider's payment id for an order: `_ok` is captured, `_fail` failed. */
export function fakePaymentId(orderId: string, result: "ok" | "fail" = "ok") {
  return `pay_fake_${orderId.replace(/^order_fake_/, "")}_${result}`;
}

export function checkoutSignature(orderId: string, paymentId: string) {
  return createHmac("sha256", FAKE_KEY_SECRET).update(`${orderId}|${paymentId}`).digest("hex");
}

/** A Razorpay-shaped webhook event for a payment. */
export function paymentEvent(event: string, p: { orderId: string; paymentId: string; amountMinor: number; status?: string }) {
  return {
    entity: "event",
    event,
    payload: {
      payment: {
        entity: {
          id: p.paymentId, entity: "payment", order_id: p.orderId, amount: p.amountMinor, currency: "INR",
          status: p.status ?? "captured", method: "upi",
          ...(p.status === "failed" ? { error_description: "Payment was declined by the bank." } : {}),
        },
      },
    },
    created_at: Math.floor(Date.now() / 1000),
  };
}

/** Posts a webhook signed with the fake webhook secret (or `signature` when given). */
export function webhookViaApi(
  request: APIRequestContext,
  payload: unknown,
  opts: { eventId?: string; signature?: string } = {},
) {
  const body = JSON.stringify(payload);
  const signature = opts.signature ?? createHmac("sha256", FAKE_WEBHOOK_SECRET).update(body).digest("hex");
  return request.post("/api/payments/webhook", {
    headers: { "content-type": "application/json", "x-razorpay-signature": signature, "x-razorpay-event-id": opts.eventId ?? `evt_${randomUUID()}` },
    data: body,
  });
}

/** Moves a booking's hold expiry into the past (as if the payment window ran out; the expiry job may not have run yet). */
export async function expireHoldNow(bookingId: string) {
  const { error } = await serviceClient()
    .from("inventory_holds")
    .update({ expires_at: new Date(Date.now() - 60_000).toISOString() })
    .eq("booking_id", bookingId);
  if (error) throw error;
}
