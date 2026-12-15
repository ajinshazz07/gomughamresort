"use server";

import { refresh } from "next/cache";
import { toActionError } from "@/lib/action-error";
import { paymentEnv } from "@/lib/env.server";
import { createClient } from "@/lib/supabase/server";
import type { Db } from "@/lib/supabase/request";
import { getCurrentUser } from "@/services/auth/session";
import { fakeCheckoutResponse } from "@/services/payments/fake-checkout";
import {
  paymentOrderSchema, startPayment, verifyCheckout, verifyPaymentSchema, type StartedPayment, type VerifyResult,
} from "@/services/payments/payments.service";

// The pay screen's server actions. They call the same payment service as /api/payments/order and /verify.

type Failure = { ok: false; error: string };
export type StartPaymentResult = { ok: true; payment: StartedPayment } | Failure;
export type VerifyPaymentResult = { ok: true; result: VerifyResult } | Failure;

const SIGN_IN = "Sign in to pay for your booking.";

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
  try {
    return { ok: true, payment: await startPayment(who.db, who.userId, parsed.data.bookingId) };
  } catch (e) {
    return toActionError(e);
  }
}

async function verify(input: { bookingId: string; orderId: string; paymentId: string; signature: string }): Promise<VerifyPaymentResult> {
  const parsed = verifyPaymentSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "We couldn't verify this payment." };
  const who = await guest();
  if (!who) return { ok: false, error: SIGN_IN };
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
export async function verifyPaymentAction(input: {
  bookingId: string; orderId: string; paymentId: string; signature: string;
}): Promise<VerifyPaymentResult> {
  return verify(input);
}

/**
 * Dev and e2e only: the test payment dialog's Pay / Fail. The fake payment id and its signature are made here,
 * then checked by the same verify path. Refused when the provider isn't the fake one.
 */
export async function fakePaymentAction(input: { bookingId: string; orderId: string; outcome: "ok" | "fail" }): Promise<VerifyPaymentResult> {
  let signed: { paymentId: string; signature: string };
  try {
    signed = fakeCheckoutResponse(paymentEnv(), String(input.orderId), input.outcome === "fail" ? "fail" : "ok");
  } catch {
    return { ok: false, error: "Test payments aren't available." };
  }
  return verify({ bookingId: input.bookingId, orderId: input.orderId, ...signed });
}
