import { expect, test } from "@playwright/test";
import { createTestCustomerSession, getViaApi } from "./helpers/bookings";
import { emailSubjectsFor, latestEmailFor } from "./helpers/mailpit";
import {
  checkoutSignature, createPendingBooking, fakePaymentId, orderViaApi, paymentEvent, verifyViaApi, webhookViaApi,
} from "./helpers/payments";
import { serviceClient } from "./helpers/supabase-admin";

/** Waits until the confirmation email arrives, then a little longer so a second one would show up too. */
async function confirmationEmails(to: string, reference: string): Promise<number> {
  await latestEmailFor(to);
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline && !(await emailSubjectsFor(to)).includes(`Booking ${reference} confirmed`)) {
    await new Promise((r) => setTimeout(r, 300));
  }
  await new Promise((r) => setTimeout(r, 1500));
  return (await emailSubjectsFor(to)).filter((s) => s === `Booking ${reference} confirmed`).length;
}

async function bookingStatus(id: string): Promise<string> {
  const { data, error } = await serviceClient().from("bookings").select("status").eq("id", id).single();
  if (error) throw error;
  return data.status;
}

test.describe("paying", () => {
  test("an order is created once and reused; a good signature confirms the booking and sends one email", async ({ request }) => {
    const { me, booking, guestEmail } = await createPendingBooking(request);

    const first = await orderViaApi(request, me.accessToken, booking.id);
    expect(first.status()).toBe(200);
    expect(first.headers()["cache-control"]).toBe("no-store");
    const order = await first.json();
    expect(order).toMatchObject({
      amountMinor: 1365000, keyId: "rzp_test_fake", provider: "fake", reference: booking.reference,
      prefill: { name: "Ann Mary", email: guestEmail, contact: "+91 98470 11111" },
    });
    expect(order.orderId).toMatch(/^order_fake_[0-9a-f]+$/);

    const again = await (await orderViaApi(request, me.accessToken, booking.id)).json();
    expect(again.orderId).toBe(order.orderId);

    const paymentId = fakePaymentId(order.orderId);
    const verified = await verifyViaApi(request, me.accessToken, {
      bookingId: booking.id, orderId: order.orderId, paymentId, signature: checkoutSignature(order.orderId, paymentId),
    });
    expect(verified.status()).toBe(200);
    expect(await verified.json()).toEqual({ status: "confirmed" });

    const got = await (await getViaApi(request, me.accessToken, booking.id)).json();
    expect(got.booking).toMatchObject({ status: "confirmed", statusLabel: "Confirmed" });
    expect(await confirmationEmails(guestEmail, booking.reference)).toBe(1);
    const mail = await latestEmailFor(guestEmail);
    expect(mail.text).toContain(`Paid ₹13,650 online (Razorpay payment ${paymentId})`);

    // the same callback again: already confirmed, no second email
    const repeat = await verifyViaApi(request, me.accessToken, {
      bookingId: booking.id, orderId: order.orderId, paymentId, signature: checkoutSignature(order.orderId, paymentId),
    });
    expect(await repeat.json()).toEqual({ status: "already_confirmed" });
    expect(await confirmationEmails(guestEmail, booking.reference)).toBe(1);
  });

  test("a forged signature is refused and changes nothing", async ({ request }) => {
    const { me, booking } = await createPendingBooking(request);
    const { orderId } = await (await orderViaApi(request, me.accessToken, booking.id)).json();
    const paymentId = fakePaymentId(orderId);
    const res = await verifyViaApi(request, me.accessToken, { bookingId: booking.id, orderId, paymentId, signature: "0".repeat(64) });
    expect(res.status()).toBe(400);
    expect(await res.json()).toEqual({ error: "We couldn't verify this payment." });
    expect(await bookingStatus(booking.id)).toBe("pending_payment");
  });

  test("a failed payment leaves the booking waiting, and the guest can try again with the same order", async ({ request }) => {
    const { me, booking } = await createPendingBooking(request);
    const { orderId } = await (await orderViaApi(request, me.accessToken, booking.id)).json();
    const failId = fakePaymentId(orderId, "fail");
    const res = await verifyViaApi(request, me.accessToken, { bookingId: booking.id, orderId, paymentId: failId, signature: checkoutSignature(orderId, failId) });
    expect(res.status()).toBe(200);
    expect(await res.json()).toEqual({ status: "failed", reason: "The payment didn't go through." });
    expect(await bookingStatus(booking.id)).toBe("pending_payment");
    expect((await (await orderViaApi(request, me.accessToken, booking.id)).json()).orderId).toBe(orderId);
  });
});

test("another guest's booking gives 404 on /order and /verify", async ({ request }) => {
  const { me, booking } = await createPendingBooking(request);
  const other = await createTestCustomerSession();
  const { orderId } = await (await orderViaApi(request, me.accessToken, booking.id)).json();

  const order = await orderViaApi(request, other.accessToken, booking.id);
  expect(order.status()).toBe(404);
  const paymentId = fakePaymentId(orderId);
  const verify = await verifyViaApi(request, other.accessToken, { bookingId: booking.id, orderId, paymentId, signature: checkoutSignature(orderId, paymentId) });
  expect(verify.status()).toBe(404);
  expect(await bookingStatus(booking.id)).toBe("pending_payment");

  // my own booking with an order that isn't mine: 404 as well
  const mine = await createPendingBooking(request);
  const wrong = await verifyViaApi(request, mine.me.accessToken, { bookingId: mine.booking.id, orderId, paymentId, signature: checkoutSignature(orderId, paymentId) });
  expect(wrong.status()).toBe(404);
});

test("RF#1: checkout callback and webhook at the same moment confirm once and send one email", async ({ request }) => {
  const { me, booking, guestEmail } = await createPendingBooking(request);
  const { orderId, amountMinor } = await (await orderViaApi(request, me.accessToken, booking.id)).json();
  const paymentId = fakePaymentId(orderId);

  const [verify, hook] = await Promise.all([
    verifyViaApi(request, me.accessToken, { bookingId: booking.id, orderId, paymentId, signature: checkoutSignature(orderId, paymentId) }),
    webhookViaApi(request, paymentEvent("payment.captured", { orderId, paymentId, amountMinor })),
  ]);
  expect(verify.status()).toBe(200);
  expect(hook.status()).toBe(200);
  const outcomes = [(await verify.json()).status, (await hook.json()).outcome].sort();
  expect(outcomes).toEqual(["already_confirmed", "confirmed"]);
  expect(await bookingStatus(booking.id)).toBe("confirmed");
  expect(await confirmationEmails(guestEmail, booking.reference)).toBe(1);
});

test.describe("the webhook alone", () => {
  test("confirms the booking; the same event id again is a duplicate", async ({ request }) => {
    const { me, booking, guestEmail } = await createPendingBooking(request);
    const { orderId, amountMinor } = await (await orderViaApi(request, me.accessToken, booking.id)).json();
    const event = paymentEvent("order.paid", { orderId, paymentId: fakePaymentId(orderId), amountMinor });
    const eventId = `evt_dup_${Date.now()}`;

    const first = await webhookViaApi(request, event, { eventId });
    expect(first.status()).toBe(200);
    expect(first.headers()["cache-control"]).toBe("no-store");
    expect(await first.json()).toEqual({ outcome: "confirmed" });
    const second = await webhookViaApi(request, event, { eventId });
    expect(second.status()).toBe(200);
    expect(await second.json()).toEqual({ outcome: "duplicate" });

    expect(await bookingStatus(booking.id)).toBe("confirmed");
    expect(await confirmationEmails(guestEmail, booking.reference)).toBe(1);
    const { data } = await serviceClient().from("payment_events").select("outcome, event_type").eq("event_id", eventId).single();
    expect(data).toEqual({ outcome: "confirmed", event_type: "order.paid" });
  });

  test("a bad or missing signature is refused with 400 and changes nothing", async ({ request }) => {
    const { me, booking } = await createPendingBooking(request);
    const { orderId, amountMinor } = await (await orderViaApi(request, me.accessToken, booking.id)).json();
    const event = paymentEvent("payment.captured", { orderId, paymentId: fakePaymentId(orderId), amountMinor });
    const bad = await webhookViaApi(request, event, { signature: "f".repeat(64) });
    expect(bad.status()).toBe(400);
    expect(await bad.json()).toEqual({ outcome: "invalid_signature" });
    const missing = await webhookViaApi(request, event, { signature: "" });
    expect(missing.status()).toBe(400);
    expect(await bookingStatus(booking.id)).toBe("pending_payment");
  });

  test("an unknown event type is ignored and an unknown order isn't retried", async ({ request }) => {
    const ignored = await webhookViaApi(request, { entity: "event", event: "invoice.paid", payload: {} });
    expect(ignored.status()).toBe(200);
    expect(await ignored.json()).toEqual({ outcome: "ignored" });

    const unknown = await webhookViaApi(request, paymentEvent("payment.captured", { orderId: "order_fake_0000", paymentId: "pay_fake_0000_ok", amountMinor: 100 }));
    expect(unknown.status()).toBe(200);
    expect(await unknown.json()).toEqual({ outcome: "unknown_order" });
  });

  test("the same event delivered 5 times at the same moment confirms once, records one event and sends one email", async ({ request }) => {
    const { me, booking, guestEmail } = await createPendingBooking(request);
    const { orderId, amountMinor } = await (await orderViaApi(request, me.accessToken, booking.id)).json();
    const event = paymentEvent("payment.captured", { orderId, paymentId: fakePaymentId(orderId), amountMinor });
    const eventId = `evt_burst_${Date.now()}`;

    const replies = await Promise.all(Array.from({ length: 5 }, () => webhookViaApi(request, event, { eventId })));
    expect(replies.map((r) => r.status())).toEqual([200, 200, 200, 200, 200]);
    const outcomes = await Promise.all(replies.map(async (r) => ((await r.json()) as { outcome: string }).outcome));
    for (const o of outcomes) expect(["confirmed", "already_confirmed", "duplicate"]).toContain(o);

    expect(await bookingStatus(booking.id)).toBe("confirmed");
    expect(await confirmationEmails(guestEmail, booking.reference)).toBe(1);
    const db = serviceClient();
    const { data: events } = await db.from("payment_events").select("event_id").eq("event_id", eventId);
    expect(events).toHaveLength(1);
    const { data: payments } = await db.from("payments").select("status, provider_payment_id").eq("booking_id", booking.id);
    expect(payments).toEqual([{ status: "paid", provider_payment_id: fakePaymentId(orderId) }]);
  });

  test("payment.captured and order.paid for one payment (two event ids) confirm once and send one email", async ({ request }) => {
    const { me, booking, guestEmail } = await createPendingBooking(request);
    const { orderId, amountMinor } = await (await orderViaApi(request, me.accessToken, booking.id)).json();
    const paymentId = fakePaymentId(orderId);

    const captured = await webhookViaApi(request, paymentEvent("payment.captured", { orderId, paymentId, amountMinor }));
    expect(await captured.json()).toEqual({ outcome: "confirmed" });
    const paid = await webhookViaApi(request, paymentEvent("order.paid", { orderId, paymentId, amountMinor }));
    expect(paid.status()).toBe(200);
    expect(await paid.json()).toEqual({ outcome: "already_confirmed" });

    expect(await bookingStatus(booking.id)).toBe("confirmed");
    expect(await confirmationEmails(guestEmail, booking.reference)).toBe(1);
    const { data } = await serviceClient().from("payments").select("status, review_reason").eq("booking_id", booking.id);
    expect(data).toEqual([{ status: "paid", review_reason: null }]);
  });

  test("a payment.failed arriving after the payment succeeded changes nothing", async ({ request }) => {
    const { me, booking } = await createPendingBooking(request);
    const { orderId, amountMinor } = await (await orderViaApi(request, me.accessToken, booking.id)).json();
    expect(await (await webhookViaApi(request, paymentEvent("payment.captured", { orderId, paymentId: fakePaymentId(orderId), amountMinor }))).json())
      .toEqual({ outcome: "confirmed" });

    const late = await webhookViaApi(request, paymentEvent("payment.failed", { orderId, paymentId: fakePaymentId(orderId, "fail"), amountMinor, status: "failed" }));
    expect(late.status()).toBe(200);

    expect(await bookingStatus(booking.id)).toBe("confirmed");
    const { data } = await serviceClient().from("payments").select("status, failure_reason").eq("booking_id", booking.id);
    expect(data).toEqual([{ status: "paid", failure_reason: null }]);
  });

  test("payment.failed leaves the booking waiting for payment", async ({ request }) => {
    const { me, booking } = await createPendingBooking(request);
    const { orderId, amountMinor } = await (await orderViaApi(request, me.accessToken, booking.id)).json();
    const res = await webhookViaApi(request, paymentEvent("payment.failed", { orderId, paymentId: fakePaymentId(orderId, "fail"), amountMinor, status: "failed" }));
    expect(res.status()).toBe(200);
    expect(await res.json()).toEqual({ outcome: "failed" });
    expect(await bookingStatus(booking.id)).toBe("pending_payment");
    const { data } = await serviceClient().from("payments").select("status, failure_reason").eq("provider_order_id", orderId).single();
    expect(data).toEqual({ status: "created", failure_reason: "Payment was declined by the bank." });
  });
});

test("refund.processed records the refund once and emails the guest once", async ({ request }) => {
  const { me, booking, guestEmail } = await createPendingBooking(request);
  const { orderId, amountMinor } = await (await orderViaApi(request, me.accessToken, booking.id)).json();
  const paymentId = fakePaymentId(orderId);
  expect(await (await webhookViaApi(request, paymentEvent("payment.captured", { orderId, paymentId, amountMinor }))).json()).toEqual({ outcome: "confirmed" });

  // A refund staff asked for (Task 6 makes these through request_refund): set up directly here.
  const db = serviceClient();
  const { data: payment } = await db.from("payments").select("id").eq("provider_order_id", orderId).single();
  const refundId = `rfnd_fake_${Date.now()}`;
  const { error } = await db.from("refunds").insert({ payment_id: payment!.id, amount_minor: 500050, reason: "Guest asked", provider_refund_id: refundId });
  expect(error).toBeNull();

  const event = { entity: "event", event: "refund.processed", payload: { refund: { entity: { id: refundId, payment_id: paymentId, amount: 500050, status: "processed", notes: {} } } } };
  expect(await (await webhookViaApi(request, event)).json()).toEqual({ outcome: "refund_processed" });
  // the same result again under another event id: nothing changes, no second email
  expect(await (await webhookViaApi(request, event)).json()).toEqual({ outcome: "refund_unchanged" });

  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline && !(await emailSubjectsFor(guestEmail)).includes(`Booking ${booking.reference} refunded`)) {
    await new Promise((r) => setTimeout(r, 300));
  }
  await new Promise((r) => setTimeout(r, 1500));
  expect((await emailSubjectsFor(guestEmail)).filter((s) => s === `Booking ${booking.reference} refunded`)).toHaveLength(1);
  expect((await latestEmailFor(guestEmail)).text).toContain(`We've refunded ₹5,000.50 for booking ${booking.reference}. It can take 5–7 working days to reach your account.`);
  const { data: refund } = await db.from("refunds").select("status").eq("provider_refund_id", refundId).single();
  expect(refund).toEqual({ status: "processed" });
});

test("signed out: /order and /verify answer 401", async ({ request }) => {
  const order = await orderViaApi(request, null, "00000000-0000-4000-8000-000000000000");
  expect(order.status()).toBe(401);
  const verify = await verifyViaApi(request, null, { bookingId: "00000000-0000-4000-8000-000000000000", orderId: "o", paymentId: "p", signature: "s" });
  expect(verify.status()).toBe(401);
});
