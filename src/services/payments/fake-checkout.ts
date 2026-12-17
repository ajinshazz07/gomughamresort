import "server-only";
import type { PaymentEnv } from "@/shared/lib/env.server";
import { hmacHex } from "./signatures";

const FAKE_ORDER = /^order_fake_([0-9a-f]{16})$/;

/**
 * Dev and e2e only: what Razorpay Checkout would hand the browser after a test payment, built on the server.
 * The payment id follows the fake provider's format (`pay_fake_<order suffix>_<ok|fail>`); the signature is the
 * checkout HMAC with the (fake) key secret. Refuses unless the fake provider is selected: nothing is ever
 * signed with the real Razorpay secret.
 */
export function fakeCheckoutResponse(env: PaymentEnv, orderId: string, outcome: "ok" | "fail"): { paymentId: string; signature: string } {
  if (env.PAYMENT_PROVIDER !== "fake") throw new Error("Test payments are only for the test payment provider.");
  const m = FAKE_ORDER.exec(orderId);
  if (!m) throw new Error("Not a test payment order.");
  const paymentId = `pay_fake_${m[1]}_${outcome}`;
  return { paymentId, signature: hmacHex(env.RAZORPAY_KEY_SECRET, `${orderId}|${paymentId}`) };
}
