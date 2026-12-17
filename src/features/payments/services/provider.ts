import "server-only";
import { paymentEnv } from "@/shared/lib/env.server";
import { createFakeProvider } from "./fake.provider";
import { createRazorpayProvider } from "./razorpay.provider";

export { PaymentProviderError } from "./provider-error";

export type ProviderPayment = {
  id: string;
  orderId: string;
  status: "created" | "authorized" | "captured" | "refunded" | "failed";
  amountMinor: number;
  currency: string;
  method: string | null;
};

export type ProviderRefund = {
  id: string;
  status: "pending" | "processed" | "failed";
  amountMinor: number;
  /** Our refunds.id, sent in the refund's notes when it was requested (null if absent or not a string). */
  ourRefundId: string | null;
};

export type PaymentProviderConfig = { keyId: string; keySecret: string; webhookSecret: string };

export interface PaymentProvider {
  name: "razorpay" | "fake";
  keyId: string;
  createOrder(i: { amountMinor: number; receipt: string; notes: Record<string, string> }): Promise<{ orderId: string }>;
  fetchPayment(paymentId: string): Promise<ProviderPayment>;
  paymentsForOrder(orderId: string): Promise<ProviderPayment[]>;
  capture(paymentId: string, amountMinor: number): Promise<ProviderPayment>;
  refund(
    paymentId: string,
    amountMinor: number,
    notes: Record<string, string>,
  ): Promise<{ refundId: string; status: "pending" | "processed" | "failed" }>;
  /** Every refund of a payment, for refunds whose webhook never arrived. */
  refundsForPayment(paymentId: string): Promise<ProviderRefund[]>;
  checkoutSignatureOk(orderId: string, paymentId: string, signature: string): boolean;
  webhookSignatureOk(rawBody: string, signature: string): boolean;
}

/** Server only. Picks the implementation from the payment settings. */
export function paymentProvider(): PaymentProvider {
  const env = paymentEnv();
  const cfg = { keyId: env.RAZORPAY_KEY_ID, keySecret: env.RAZORPAY_KEY_SECRET, webhookSecret: env.RAZORPAY_WEBHOOK_SECRET };
  return env.PAYMENT_PROVIDER === "fake" ? createFakeProvider(cfg) : createRazorpayProvider(cfg);
}
