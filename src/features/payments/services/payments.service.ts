import "server-only";
import { z } from "zod";
import { createAdminClient } from "@/server/supabase/admin";
import type { Db } from "@/server/supabase/request";
import { BookingError, getBooking, throwBookingError, type BookingView } from "@/features/bookings/services/bookings.service";
import { sendBookingEmail } from "@/server/notifications/notification.service";
import { paymentProvider, type PaymentProvider, type ProviderPayment } from "./provider";
import { providerFailureLog } from "./provider-error";

// Phase 5 payments. Money state is written only by the service-role database functions (Task 2); this file
// checks signatures, asks the provider what really happened and passes the provider's numbers to them.
// Provider errors never reach a response or a log with their details (they may echo request data).

const PROVIDER_DOWN = "We couldn't reach the payment service. Please try again.";
const FAILED_DEFAULT = "The payment didn't go through.";
/** Deadlock / serialization failure: record_payment_captured can rarely hit one at the edge of the payment window. */
const RETRYABLE = new Set(["40P01", "40001"]);
const CONFIRMED_STATUSES = new Set(["confirmed", "checked_in", "checked_out"]);

export const paymentOrderSchema = z.object({ bookingId: z.guid("Booking not found.") });

const idText = (what: string) => z.string({ error: `Send the ${what}.` }).trim().min(1, `Send the ${what}.`).max(100, `The ${what} is too long.`);
export const verifyPaymentSchema = z.object({
  bookingId: idText("booking id"),
  orderId: idText("order id"),
  paymentId: idText("payment id"),
  signature: idText("signature"),
});

export type StartedPayment = {
  orderId: string;
  amountMinor: number;
  keyId: string;
  provider: "razorpay" | "fake";
  prefill: { name: string; email: string; contact: string };
  reference: string;
};

export type VerifyResult =
  | { status: "confirmed" | "already_confirmed" | "late" | "mismatch" }
  | { status: "failed"; reason: string };

type CaptureOutcome = "confirmed" | "already_confirmed" | "late" | "mismatch";
type DbError = { code?: string; message: string };

/** Any provider failure (PaymentProviderError, a timeout, a body that isn't JSON) is "the provider is unavailable". */
async function fromProvider<T>(call: () => Promise<T>): Promise<T> {
  try {
    return await call();
  } catch (error) {
    console.error(providerFailureLog(error));
    throw new BookingError(PROVIDER_DOWN, 502);
  }
}

async function mustOwn(db: Db, userId: string, bookingId: string): Promise<BookingView> {
  const booking = await getBooking(db, bookingId, { ownerId: userId });
  if (!booking) throw new BookingError("Booking not found.", 404);
  return booking;
}

/** Waiting for payment with time left on the window (the expiry job may not have run yet: the clock decides). */
export const paymentWindowOpen = (b: Pick<BookingView, "status" | "holdExpiresAt">) =>
  b.status === "pending_payment" && b.holdExpiresAt !== null && Date.parse(b.holdExpiresAt) > Date.now();

async function openOrder(bookingId: string): Promise<{ orderId: string; amountMinor: number } | null> {
  const { data, error } = await createAdminClient().rpc("open_payment_order", { p_booking_id: bookingId });
  if (error) throwBookingError(error);
  const row = data?.[0];
  return row ? { orderId: row.provider_order_id, amountMinor: Number(row.amount_minor) } : null;
}

/** Opens checkout for the caller's booking waiting for payment: the open order again, or a new one. */
export async function startPayment(db: Db, userId: string, bookingId: string): Promise<StartedPayment> {
  const booking = await mustOwn(db, userId, bookingId);
  const provider = paymentProvider();
  const started = (o: { orderId: string; amountMinor: number }): StartedPayment => ({
    orderId: o.orderId,
    amountMinor: o.amountMinor,
    keyId: provider.keyId,
    provider: provider.name,
    prefill: { name: booking.guestName ?? "", email: booking.guestEmail ?? "", contact: booking.guestPhone ?? "" },
    reference: booking.reference,
  });

  const existing = await openOrder(booking.id);
  if (existing) return started(existing);
  // Don't create an order at Razorpay for a booking that can't be paid (the database checks again).
  if (!paymentWindowOpen(booking)) throw new BookingError("This booking can't be paid now.", 409);

  const { orderId } = await fromProvider(() =>
    provider.createOrder({
      amountMinor: booking.totalMinor,
      receipt: booking.reference,
      notes: { booking_id: booking.id, reference: booking.reference },
    }),
  );
  const { error } = await createAdminClient().rpc("record_payment_order", {
    p_booking_id: booking.id, p_provider: provider.name, p_order_id: orderId, p_amount_minor: booking.totalMinor,
  });
  if (error) {
    // Two clicks at once: the other request recorded its order first. Use that one (ours stays unused, harmless).
    const raced = await openOrder(booking.id);
    if (raced) return started(raced);
    throwBookingError(error);
  }
  return started({ orderId, amountMinor: booking.totalMinor });
}

/** Calls record_payment_captured, once more on a deadlock. Null when the order is unknown (KR004). */
async function recordCaptured(p: ProviderPayment): Promise<CaptureOutcome | null> {
  const call = () =>
    createAdminClient().rpc("record_payment_captured", {
      p_order_id: p.orderId, p_payment_id: p.id, p_amount_minor: p.amountMinor, p_currency: p.currency, p_method: p.method ?? "unknown",
    });
  let { data, error } = await call();
  if (error && RETRYABLE.has(error.code)) ({ data, error } = await call());
  if (error) {
    if (RETRYABLE.has(error.code)) throw new BookingError("Please try again.", 503);
    if (error.code === "KR004") return null;
    throwBookingError(error);
  }
  return data as CaptureOutcome;
}

async function bookingForOrder(orderId: string): Promise<{ paymentRowId: string; booking: BookingView | null } | null> {
  const admin = createAdminClient();
  const { data, error } = await admin.from("payments").select("id, booking_id").eq("provider_order_id", orderId).maybeSingle();
  if (error) throw new Error(`payment lookup failed: ${error.message}`);
  if (!data) return null;
  return { paymentRowId: data.id, booking: await getBooking(admin, data.booking_id) };
}

async function sendConfirmed(booking: BookingView | null, p: ProviderPayment) {
  if (booking) await sendBookingEmail("confirmed", booking, { payment: { amountMinor: p.amountMinor, providerPaymentId: p.id } });
}

/**
 * The checkout callback. The browser's signature is checked, then the payment is fetched from the provider:
 * only the provider's status, amount, currency and order are used.
 */
export async function verifyCheckout(
  db: Db,
  userId: string,
  input: { bookingId: string; orderId: string; paymentId: string; signature: string },
): Promise<VerifyResult> {
  const booking = await mustOwn(db, userId, input.bookingId);
  const { data: order, error } = await createAdminClient()
    .from("payments")
    .select("booking_id")
    .eq("provider_order_id", input.orderId)
    .maybeSingle();
  if (error) throw new Error(`payment lookup failed: ${error.message}`);
  if (!order || order.booking_id !== booking.id) throw new BookingError("Payment not found.", 404);

  const provider: PaymentProvider = paymentProvider();
  if (!provider.checkoutSignatureOk(input.orderId, input.paymentId, input.signature)) {
    throw new BookingError("We couldn't verify this payment.", 400);
  }

  let payment = await fromProvider(() => provider.fetchPayment(input.paymentId));
  if (payment.orderId !== input.orderId) throw new BookingError("We couldn't verify this payment.", 400);
  if (payment.status === "failed") {
    const { error: failError } = await createAdminClient().rpc("record_payment_failed", {
      p_order_id: input.orderId, p_payment_id: payment.id, p_reason: FAILED_DEFAULT,
    });
    if (failError) throwBookingError(failError);
    return { status: "failed", reason: FAILED_DEFAULT };
  }
  if (payment.status === "authorized") {
    const authorized = payment;
    payment = await fromProvider(() => provider.capture(authorized.id, authorized.amountMinor));
  }
  if (payment.status !== "captured") throw new BookingError("The payment hasn't gone through yet.", 409);

  const outcome = await recordCaptured(payment);
  if (outcome === null) throw new BookingError("This payment doesn't match the booking.", 409);

  const after = await getBooking(db, booking.id, { ownerId: userId });
  if (outcome === "confirmed") await sendConfirmed(after, payment);
  // What the guest sees follows the booking: a confirmed booking is "confirmed" for the call that confirmed it,
  // and "already confirmed" for every other (even a repeat that the database reports as a flagged double payment).
  if (after && CONFIRMED_STATUSES.has(after.status)) return { status: outcome === "confirmed" ? "confirmed" : "already_confirmed" };
  return { status: outcome };
}

export type RecheckResult = CaptureOutcome | "not_paid";

/**
 * Staff "Check with Razorpay": asks the provider for the order's payments (for a webhook that never came) and
 * records a captured one exactly as the checkout callback would. Permission is checked by the caller.
 */
export async function recheckOrder(orderId: string): Promise<RecheckResult> {
  const provider = paymentProvider();
  const payments = await fromProvider(() => provider.paymentsForOrder(orderId));
  let payment = payments.find((p) => p.orderId === orderId && p.status === "captured")
    ?? payments.find((p) => p.orderId === orderId && p.status === "authorized");
  if (!payment) return "not_paid";
  if (payment.status === "authorized") {
    const authorized = payment;
    payment = await fromProvider(() => provider.capture(authorized.id, authorized.amountMinor));
    if (payment.status !== "captured") return "not_paid";
  }
  const outcome = await recordCaptured(payment);
  if (outcome === null) throw new BookingError("This payment doesn't match the booking.", 409);
  if (outcome === "confirmed") await sendConfirmed((await bookingForOrder(orderId))?.booking ?? null, payment);
  return outcome;
}

// ============================================================ webhook

const paymentEntity = z.object({
  id: z.string().min(1).max(100),
  order_id: z.string().min(1).max(100),
  amount: z.number().int().nonnegative(),
  currency: z.string().min(1).max(10),
  method: z.string().nullish(),
  error_description: z.string().nullish(),
});
const refundEntity = z.object({
  id: z.string().min(1).max(100),
  payment_id: z.string().nullish(),
  notes: z.union([z.record(z.string(), z.unknown()), z.array(z.unknown())]).nullish(),
  error_description: z.string().nullish(),
});
const eventSchema = z.object({ event: z.string().min(1).max(100), payload: z.record(z.string(), z.unknown()).optional() });

export type WebhookResult = { status: number; outcome: string };

type Processed = { status: number; outcome: string; paymentRowId?: string | null };

const entityOf = (payload: Record<string, unknown> | undefined, key: string): unknown =>
  (payload?.[key] as { entity?: unknown } | undefined)?.entity;

async function onCaptured(payload: Record<string, unknown> | undefined): Promise<Processed> {
  const e = paymentEntity.safeParse(entityOf(payload, "payment"));
  if (!e.success) return { status: 400, outcome: "invalid_payload" };
  const p: ProviderPayment = {
    id: e.data.id, orderId: e.data.order_id, status: "captured", amountMinor: e.data.amount, currency: e.data.currency, method: e.data.method ?? null,
  };
  let outcome: CaptureOutcome | null;
  try {
    outcome = await recordCaptured(p);
  } catch (err) {
    if (err instanceof BookingError && err.status === 503) return { status: 503, outcome: "retry" };
    throw err;
  }
  if (outcome === null) return { status: 200, outcome: "unknown_order" };
  const found = await bookingForOrder(p.orderId);
  if (outcome === "confirmed") await sendConfirmed(found?.booking ?? null, p);
  return { status: 200, outcome, paymentRowId: found?.paymentRowId ?? null };
}

async function onFailed(payload: Record<string, unknown> | undefined): Promise<Processed> {
  const e = paymentEntity.safeParse(entityOf(payload, "payment"));
  if (!e.success) return { status: 400, outcome: "invalid_payload" };
  const { error } = await createAdminClient().rpc("record_payment_failed", {
    p_order_id: e.data.order_id, p_payment_id: e.data.id, p_reason: (e.data.error_description || FAILED_DEFAULT).slice(0, 300),
  });
  if (error?.code === "KR004") return { status: 200, outcome: "unknown_order" };
  if (error) throw new Error(`record_payment_failed: ${error.message}`);
  const found = await bookingForOrder(e.data.order_id);
  return { status: 200, outcome: "failed", paymentRowId: found?.paymentRowId ?? null };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function onRefund(payload: Record<string, unknown> | undefined, processed: boolean): Promise<Processed> {
  const e = refundEntity.safeParse(entityOf(payload, "refund"));
  if (!e.success) return { status: 400, outcome: "invalid_payload" };
  const admin = createAdminClient();
  const columns = "id, payment_id, amount_minor, payments(booking_id, provider_payment_id)";
  type RefundRow = { id: string; payment_id: string; amount_minor: number; payments: { booking_id: string; provider_payment_id: string | null } | null };

  // Found by the provider's refund id; a refund whose id wasn't stored yet is found by the id we sent in its notes.
  let { data: refund, error } = await admin.from("refunds").select(columns).eq("provider_refund_id", e.data.id).maybeSingle();
  if (error) throw new Error(`refund lookup failed: ${error.message}`);
  const noteId = !Array.isArray(e.data.notes) ? e.data.notes?.refund_id : undefined;
  if (!refund && typeof noteId === "string" && UUID.test(noteId)) {
    ({ data: refund, error } = await admin.from("refunds").select(columns).eq("id", noteId).maybeSingle());
    if (error) throw new Error(`refund lookup failed: ${error.message}`);
  }
  const row = refund as unknown as RefundRow | null;
  // The notes could name another payment's refund: only accept it for the payment the event is about.
  if (!row || (e.data.payment_id && row.payments?.provider_payment_id && row.payments.provider_payment_id !== e.data.payment_id)) {
    return { status: 200, outcome: "unknown_refund" };
  }

  const { data: moved, error: resultError } = await admin.rpc("record_refund_result", {
    p_refund_id: row.id, p_provider_refund_id: e.data.id, p_status: processed ? "processed" : "failed",
    p_failure: processed ? "" : (e.data.error_description || "The refund failed.").slice(0, 300),
  });
  if (resultError) throw new Error(`record_refund_result: ${resultError.message}`);
  if (moved && row.payments) {
    const booking = await getBooking(admin, row.payments.booking_id);
    if (booking) await sendBookingEmail("refunded", booking, { refundMinor: Number(row.amount_minor) });
  }
  return {
    status: 200,
    outcome: moved ? "refund_processed" : processed ? "refund_unchanged" : "refund_failed",
    paymentRowId: row.payment_id,
  };
}

/**
 * A Razorpay webhook. Order: signature → event id seen before? → process (idempotent database functions) →
 * record the event with its outcome. Nothing is recorded when processing must be retried (503 / 500), so
 * Razorpay's retry is processed again rather than taken for a duplicate.
 */
export async function handleWebhook(rawBody: string, signature: string | null, eventId: string | null): Promise<WebhookResult> {
  if (!signature || !paymentProvider().webhookSignatureOk(rawBody, signature)) return { status: 400, outcome: "invalid_signature" };
  const id = eventId?.trim();
  if (!id || id.length > 100) return { status: 400, outcome: "missing_event_id" };

  let parsed: z.infer<typeof eventSchema>;
  try {
    const r = eventSchema.safeParse(JSON.parse(rawBody));
    if (!r.success) return { status: 400, outcome: "invalid_payload" };
    parsed = r.data;
  } catch {
    return { status: 400, outcome: "invalid_payload" };
  }

  const admin = createAdminClient();
  const { data: seen, error: seenError } = await admin.from("payment_events").select("event_id").eq("event_id", id).maybeSingle();
  if (seenError) throw new Error(`payment event lookup failed: ${seenError.message}`);
  if (seen) return { status: 200, outcome: "duplicate" };

  let result: Processed;
  switch (parsed.event) {
    case "payment.captured":
    case "order.paid":
      result = await onCaptured(parsed.payload);
      break;
    case "payment.failed":
      result = await onFailed(parsed.payload);
      break;
    case "refund.processed":
    case "refund.failed":
      result = await onRefund(parsed.payload, parsed.event === "refund.processed");
      break;
    default:
      result = { status: 200, outcome: "ignored" };
  }
  if (result.status !== 200) return { status: result.status, outcome: result.outcome };

  const { error } = await admin.from("payment_events").insert({
    event_id: id, event_type: parsed.event, payment_id: result.paymentRowId ?? null, outcome: result.outcome,
  });
  if (error) {
    // The same delivery processed twice at once: the work was idempotent, and the other request recorded it.
    if (error.code === "23505") return { status: 200, outcome: "duplicate" };
    throw new Error(`payment event insert failed: ${(error as DbError).message}`);
  }
  return { status: 200, outcome: result.outcome };
}
