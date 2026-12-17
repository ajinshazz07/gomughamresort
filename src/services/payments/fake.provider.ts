import { randomBytes } from "node:crypto";
import { createAdminClient } from "@/server/supabase/admin";
import { PaymentProviderError } from "./provider-error";
import { checkoutSignatureOk, webhookSignatureOk } from "./signatures";
import type { PaymentProvider, PaymentProviderConfig, ProviderPayment } from "./provider";

/** Looks up the amount stored for an order; null when the order is unknown. */
export type AmountLookup = (orderId: string) => Promise<number | null>;

/** The refunds stored for a payment (by its provider payment id). */
export type RefundLookup = (paymentId: string) => Promise<{ id: string; providerRefundId: string | null; amountMinor: number }[]>;

const ORDER_PREFIX = "order_fake_";
const PAY_RE = /^pay_fake_([0-9a-f]+)_(ok|fail)$/;

async function amountFromDb(orderId: string): Promise<number | null> {
  const { data, error } = await createAdminClient()
    .from("payments")
    .select("amount_minor")
    .eq("provider_order_id", orderId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new PaymentProviderError("Could not read the order amount.");
  return data ? Number(data.amount_minor) : null;
}

async function refundsFromDb(paymentId: string) {
  const { data, error } = await createAdminClient()
    .from("refunds")
    .select("id, provider_refund_id, amount_minor, payments!inner(provider_payment_id)")
    .eq("payments.provider_payment_id", paymentId);
  if (error) throw new PaymentProviderError("Could not read the refunds.");
  return (data ?? []).map((r) => ({ id: r.id, providerRefundId: r.provider_refund_id, amountMinor: Number(r.amount_minor) }));
}

export function createFakeProvider(
  cfg: PaymentProviderConfig,
  lookup: AmountLookup = amountFromDb,
  refundLookup: RefundLookup = refundsFromDb,
): PaymentProvider {
  const payment = (id: string, orderId: string, status: ProviderPayment["status"], amountMinor: number): ProviderPayment => ({
    id, orderId, status, amountMinor, currency: "INR", method: "fake",
  });

  async function fetchPayment(paymentId: string): Promise<ProviderPayment> {
    const m = PAY_RE.exec(paymentId);
    if (!m) throw new PaymentProviderError("Unknown fake payment.", 404);
    const orderId = ORDER_PREFIX + m[1];
    const amount = await lookup(orderId);
    if (amount === null) throw new PaymentProviderError("Unknown fake payment.", 404);
    return payment(paymentId, orderId, m[2] === "ok" ? "captured" : "failed", amount);
  }

  return {
    name: "fake",
    keyId: cfg.keyId,
    async createOrder() {
      return { orderId: ORDER_PREFIX + randomBytes(8).toString("hex") };
    },
    fetchPayment,
    async paymentsForOrder(orderId) {
      const amount = await lookup(orderId);
      if (amount === null || !orderId.startsWith(ORDER_PREFIX)) return [];
      return [payment(`pay_fake_${orderId.slice(ORDER_PREFIX.length)}_ok`, orderId, "captured", amount)];
    },
    async capture(paymentId) {
      const p = await fetchPayment(paymentId);
      return { ...p, status: "captured" };
    },
    async refund() {
      return { refundId: "rfnd_fake_" + randomBytes(8).toString("hex"), status: "processed" };
    },
    // The fake "Razorpay" has processed every refund it was asked for.
    async refundsForPayment(paymentId) {
      return (await refundLookup(paymentId)).map((r) => ({
        id: r.providerRefundId ?? `rfnd_fake_${r.id}`, status: "processed" as const, amountMinor: r.amountMinor, ourRefundId: r.id,
      }));
    },
    checkoutSignatureOk: (orderId, paymentId, signature) => checkoutSignatureOk(cfg.keySecret, orderId, paymentId, signature),
    webhookSignatureOk: (rawBody, signature) => webhookSignatureOk(cfg.webhookSecret, rawBody, signature),
  };
}
