"use server";

import { refresh } from "next/cache";
import { toActionError } from "@/shared/lib/action-error";
import { paymentEnv } from "@/shared/lib/env.server";
import { createClient } from "@/server/supabase/server";
import type { Db } from "@/server/supabase/request";
import { getCurrentUser } from "@/features/auth/services/session";
import { fakeCheckoutResponse } from "@/features/payments/services/fake-checkout";
import { underRateLimit } from "@/server/security/rate-limit";
import {
  paymentOrderSchema, startPayment, verifyCheckout, verifyPaymentSchema, type StartedPayment, type VerifyResult,
} from "@/features/payments/services/payments.service";

// The pay screen's server actions. They call the same payment service as /api/payments/order and /verify,
// with the same per-guest limits (20 orders, 30 verifies a minute).

type Failure = { ok: false; error: string };
export type StartPaymentResult = { ok: true; payment: StartedPayment } | Failure;
export type VerifyPaymentResult = { ok: true; result: VerifyResult } | Failure;

const SIGN_IN = "Sign in to pay for your booking.";
const TOO_MANY = "Too many payment attempts. Try again in a minute.";

async function guest() {
  const user = await getCurrentUser();
  return user ? { userId: user.id, db: (await createClient()) as unknown as Db } : null;
}

/** Opens checkout: the open order again, or a new one. Only the public key id and order details reach the browser. */
export async function startPaymentAction(bookingId: string): Promise<StartPaymentResult> {
  const parsed = paymentOrderSchema.safeParse({ bookingId });
  if (!parsed.success) return { ok: false, error: "Booking not found." };
  const who = await guest();
  if (!who) return { ok: false, error: SIGN_IN };
  if (!(await underRateLimit(`pay-order:${who.userId}`, 20))) return { ok: false, error: TOO_MANY };
  try {
    return { ok: true, payment: await startPayment(who.db, who.userId, parsed.data.bookingId) };
  } catch (e) {
    return toActionError(e);
  }
}

type Guest = NonNullable<Awaited<ReturnType<typeof guest>>>;
type CheckoutInput = { bookingId: string; orderId: string; paymentId: string; signature: string };

async function verify(who: Guest, input: CheckoutInput): Promise<VerifyPaymentResult> {
  if (!(await underRateLimit(`pay-verify:${who.userId}`, 30))) return { ok: false, error: TOO_MANY };
  const parsed = verifyPaymentSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "We couldn't verify this payment." };
  let result: VerifyResult;
  try {
    result = await verifyCheckout(who.db, who.userId, parsed.data);
  } catch (e) {
    return toActionError(e);
  }
  if (result.status !== "failed") refresh();
  return { ok: true, result };
}

/** Razorpay Checkout's success handler: the server checks the signature and asks Razorpay what happened. */
export async function verifyPaymentAction(input: CheckoutInput): Promise<VerifyPaymentResult> {
  const who = await guest();
  if (!who) return { ok: false, error: SIGN_IN };
  return verify(who, input);
}

/**
 * Dev and e2e only: the test payment dialog's Pay / Fail. The fake payment id and its signature are made here,
 * then checked by the same verify path. Refused when the provider isn't the fake one.
 */
export async function fakePaymentAction(input: { bookingId: string; orderId: string; outcome: "ok" | "fail" }): Promise<VerifyPaymentResult> {
  const who = await guest();
  if (!who) return { ok: false, error: SIGN_IN };
  let signed: { paymentId: string; signature: string };
  try {
    signed = fakeCheckoutResponse(paymentEnv(), String(input.orderId), input.outcome === "fail" ? "fail" : "ok");
  } catch {
    return { ok: false, error: "Test payments aren't available." };
  }
  return verify(who, { bookingId: input.bookingId, orderId: input.orderId, ...signed });
}
