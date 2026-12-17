import "server-only";
import { UserFacingError } from "@/shared/lib/action-error";
import { refundRequestSchema } from "@/features/payments/schemas/refund-schema";
import { createAdminClient } from "@/server/supabase/admin";
import { createClient } from "@/server/supabase/server";
import type { Db } from "@/server/supabase/request";
import { requirePermission } from "@/features/auth/services/session";
import { logAdminAction } from "@/server/audit/audit.service";
import { getBooking, throwBookingError } from "@/features/bookings/services/bookings.service";
import { sendBookingEmail } from "@/server/notifications/notification.service";
import { recheckOrder } from "./payments.service";
import { paymentProvider, PaymentProviderError } from "./provider";

// Staff side of Phase 5: payments, refunds and payments needing attention. Reads use the staff session (RLS:
// payments.view); refunds start through request_refund as the staff member (refunds.create, locked total) and
// only the provider's answer is written with the service role.

export const PAYMENTS_PER_PAGE = 25;

export type ReviewReason = "late_payment" | "amount_mismatch";

export type RefundView = {
  id: string;
  amountMinor: number;
  status: "pending" | "processed" | "failed";
  reason: string;
  failureReason: string | null;
  createdAt: string;
};

export type PaymentView = {
  id: string;
  bookingId: string;
  reference: string;
  guestName: string | null;
  provider: string;
  providerOrderId: string;
  providerPaymentId: string | null;
  status: "created" | "paid" | "failed";
  amountMinor: number;
  method: string | null;
  failureReason: string | null;
  reviewReason: ReviewReason | null;
  reviewedAt: string | null;
  createdAt: string;
  refunds: RefundView[];
  /** Pending and processed refunds (a failed refund gives nothing back). */
  refundedMinor: number;
};

const COLUMNS =
  "id, booking_id, provider, provider_order_id, provider_payment_id, status, amount_minor, method, failure_reason, review_reason, reviewed_at, created_at, " +
  "bookings(reference, guest_name), refunds(id, amount_minor, status, reason, failure_reason, created_at)";

type Row = {
  id: string; booking_id: string; provider: string; provider_order_id: string; provider_payment_id: string | null;
  status: PaymentView["status"]; amount_minor: number; method: string | null; failure_reason: string | null;
  review_reason: ReviewReason | null; reviewed_at: string | null; created_at: string;
  bookings: { reference: string; guest_name: string | null } | null;
  refunds: { id: string; amount_minor: number; status: RefundView["status"]; reason: string; failure_reason: string | null; created_at: string }[];
};

function toView(r: Row): PaymentView {
  const refunds = [...(r.refunds ?? [])]
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .map((f) => ({
      id: f.id, amountMinor: Number(f.amount_minor), status: f.status, reason: f.reason, failureReason: f.failure_reason, createdAt: f.created_at,
    }));
  return {
    id: r.id, bookingId: r.booking_id, reference: r.bookings?.reference ?? "—", guestName: r.bookings?.guest_name ?? null,
    provider: r.provider, providerOrderId: r.provider_order_id, providerPaymentId: r.provider_payment_id, status: r.status,
    amountMinor: Number(r.amount_minor), method: r.method, failureReason: r.failure_reason, reviewReason: r.review_reason,
    reviewedAt: r.reviewed_at, createdAt: r.created_at, refunds,
    refundedMinor: refunds.filter((f) => f.status !== "failed").reduce((sum, f) => sum + f.amountMinor, 0),
  };
}

async function db(): Promise<Db> {
  return (await createClient()) as unknown as Db;
}

const needsAttention = <T extends { not: (c: string, op: string, v: null) => T; is: (c: string, v: null) => T }>(q: T) =>
  q.not("review_reason", "is", null).is("reviewed_at", null);

/** All payments, newest first, 25 a page (payments.view). `attention`: only those flagged and not yet handled. */
export async function listPayments(f: { attention?: boolean; page?: number }): Promise<{ payments: PaymentView[]; total: number; attentionCount: number }> {
  await requirePermission("payments.view");
  const client = await db();
  const page = Math.max(1, Math.floor(f.page ?? 1));
  let query = client.from("payments").select(COLUMNS, { count: "exact" });
  if (f.attention) query = needsAttention(query);
  const { data, error, count } = await query
    .order("created_at", { ascending: false })
    .range((page - 1) * PAYMENTS_PER_PAGE, page * PAYMENTS_PER_PAGE - 1);
  if (error) throw new Error(`payments lookup failed: ${error.message}`);

  const { count: attentionCount, error: countError } = await needsAttention(
    client.from("payments").select("id", { count: "exact", head: true }),
  );
  if (countError) throw new Error(`payments count failed: ${countError.message}`);
  return { payments: (data as unknown as Row[]).map(toView), total: count ?? 0, attentionCount: attentionCount ?? 0 };
}

/** One booking's payments, newest first (payments.view; the caller has checked it). */
export async function paymentsForBooking(bookingId: string): Promise<PaymentView[]> {
  const { data, error } = await (await db())
    .from("payments")
    .select(COLUMNS)
    .eq("booking_id", bookingId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(`payments lookup failed: ${error.message}`);
  return (data as unknown as Row[]).map(toView);
}

async function paymentRow(client: Db, id: string) {
  const { data, error } = await client
    .from("payments")
    .select("id, booking_id, provider_order_id, provider_payment_id, bookings(reference)")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`payment lookup failed: ${error.message}`);
  if (!data) throw new UserFacingError("Payment not found.");
  return data as unknown as { id: string; booking_id: string; provider_order_id: string; provider_payment_id: string | null; bookings: { reference: string } | null };
}

/**
 * Refunds part or all of a paid payment (refunds.create). The database reserves the amount first (two refunds at
 * once can't both fit), then Razorpay is asked, then its answer is recorded. Returns the message for staff.
 */
export async function requestRefund(input: { paymentId: string; amount: string; reason: string }): Promise<string> {
  const user = await requirePermission("refunds.create");
  const parsed = refundRequestSchema.safeParse(input);
  if (!parsed.success) throw new UserFacingError(parsed.error.issues[0].message);
  const { paymentId, amountMinor, reason } = parsed.data;

  const client = await db();
  const payment = await paymentRow(client, paymentId);
  const { data: refundId, error } = await client.rpc("request_refund", { p_payment_id: paymentId, p_amount_minor: amountMinor, p_reason: reason });
  if (error) throwBookingError(error);

  await logAdminAction({
    actorId: user.id, action: "payment.refund_requested", entityType: "payment", entityId: paymentId,
    metadata: { reference: payment.bookings?.reference ?? null, amount_minor: amountMinor },
  });

  const admin = createAdminClient();
  const record = async (status: "pending" | "processed" | "failed", providerRefundId: string | null, failure: string) => {
    const { data: moved, error: resultError } = await admin.rpc("record_refund_result", {
      p_refund_id: refundId as string, p_provider_refund_id: providerRefundId as string, p_status: status, p_failure: failure,
    });
    if (resultError) throw new Error(`record_refund_result: ${resultError.message}`);
    return moved === true;
  };

  let result: { refundId: string; status: "pending" | "processed" | "failed" };
  try {
    if (!payment.provider_payment_id) throw new PaymentProviderError("No provider payment id.", 400);
    const providerPaymentId = payment.provider_payment_id;
    result = await paymentProvider().refund(providerPaymentId, amountMinor, { refund_id: refundId as string, reference: payment.bookings?.reference ?? "" });
  } catch (e) {
    console.error("refund request to the payment provider failed");
    // A 4xx is a definite "no": the amount is released. Anything else may have gone through, so the refund
    // stays pending until Razorpay's webhook (it carries our refund id in its notes) says what happened.
    if (e instanceof PaymentProviderError && e.status !== undefined && e.status >= 400 && e.status < 500) {
      await record("failed", null, "Razorpay refused the refund.");
      throw new UserFacingError("Razorpay refused the refund. Nothing was refunded.");
    }
    throw new UserFacingError("We couldn't reach Razorpay. The refund is waiting; check it again later.");
  }

  const moved = await record(result.status, result.refundId, result.status === "failed" ? "The refund failed." : "");
  if (result.status === "failed") throw new UserFacingError("Razorpay refused the refund. Nothing was refunded.");
  if (moved) {
    const booking = await getBooking(admin, payment.booking_id);
    if (booking) await sendBookingEmail("refunded", booking, { refundMinor: amountMinor });
  }
  return result.status === "processed" ? "Refund processed." : "Refund started: Razorpay will confirm it shortly.";
}

const CHECK_MESSAGES = {
  confirmed: "Payment found: the booking is confirmed.",
  already_confirmed: "Payment found: the booking was already confirmed.",
  late: "Payment found, but the booking had expired: refund it.",
  mismatch: "Payment found with a different amount: check and refund.",
  not_paid: "Razorpay has no completed payment for this order yet.",
} as const;

/** Asks Razorpay about an order whose webhook may have been missed (payments.view). Returns the message for staff. */
export async function checkPayment(paymentId: string): Promise<string> {
  const user = await requirePermission("payments.view");
  const payment = await paymentRow(await db(), paymentId);
  const outcome = await recheckOrder(payment.provider_order_id);
  await logAdminAction({
    actorId: user.id, action: "payment.checked", entityType: "payment", entityId: paymentId,
    metadata: { reference: payment.bookings?.reference ?? null, outcome },
  });
  return CHECK_MESSAGES[outcome];
}

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/**
 * Asks Razorpay how a payment's pending refunds ended (payments.view): for a refund.processed / refund.failed
 * webhook that never came, e.g. on localhost. Matches by Razorpay's refund id, else by our id in its notes.
 * record_refund_result is final and idempotent, so this and a late webhook can't both send the email.
 */
export async function checkRefunds(paymentId: string): Promise<string> {
  const user = await requirePermission("payments.view");
  const client = await db();
  const payment = await paymentRow(client, paymentId);
  const { data: pending, error } = await client
    .from("refunds")
    .select("id, provider_refund_id, amount_minor")
    .eq("payment_id", paymentId)
    .eq("status", "pending");
  if (error) throw new Error(`refunds lookup failed: ${error.message}`);
  if (!pending?.length) return "No refunds are waiting.";
  if (!payment.provider_payment_id) throw new UserFacingError("This payment has no Razorpay payment id.");

  const providerPaymentId = payment.provider_payment_id;
  let found: Awaited<ReturnType<ReturnType<typeof paymentProvider>["refundsForPayment"]>>;
  try {
    found = await paymentProvider().refundsForPayment(providerPaymentId);
  } catch {
    console.error("refund lookup at the payment provider failed");
    throw new UserFacingError("We couldn't reach Razorpay. Please try again.");
  }

  const admin = createAdminClient();
  const counts = { processed: 0, failed: 0, pending: 0 };
  let booking: Awaited<ReturnType<typeof getBooking>> | undefined;
  for (const row of pending) {
    const match = found.find((f) => (row.provider_refund_id !== null && f.id === row.provider_refund_id) || f.ourRefundId === row.id);
    if (!match || match.status === "pending") {
      counts.pending += 1;
      continue;
    }
    const { data: moved, error: resultError } = await admin.rpc("record_refund_result", {
      p_refund_id: row.id, p_provider_refund_id: match.id, p_status: match.status,
      p_failure: match.status === "failed" ? "Razorpay couldn't complete the refund." : "",
    });
    if (resultError) throw new Error(`record_refund_result: ${resultError.message}`);
    counts[match.status] += 1;
    if (moved) {
      booking ??= await getBooking(admin, payment.booking_id);
      if (booking) await sendBookingEmail("refunded", booking, { refundMinor: Number(row.amount_minor) });
    }
  }

  await logAdminAction({
    actorId: user.id, action: "payment.refunds_checked", entityType: "payment", entityId: paymentId,
    metadata: { reference: payment.bookings?.reference ?? null, ...counts },
  });
  const parts = [
    counts.processed ? `${plural(counts.processed, "refund")} processed.` : "",
    counts.failed ? `${plural(counts.failed, "refund")} failed at Razorpay: nothing was refunded for ${counts.failed === 1 ? "it" : "them"}.` : "",
    counts.pending ? `Razorpay is still processing ${plural(counts.pending, "refund")}.` : "",
  ];
  return parts.filter(Boolean).join(" ");
}

/** Takes a flagged payment off the "Needs attention" list (refunds.create). */
export async function markReviewed(paymentId: string): Promise<void> {
  const user = await requirePermission("refunds.create");
  const { error } = await (await db()).rpc("mark_payment_reviewed", { p_payment_id: paymentId });
  if (error) throwBookingError(error);
  await logAdminAction({ actorId: user.id, action: "payment.reviewed", entityType: "payment", entityId: paymentId });
}
