"use server";

import { refresh } from "next/cache";
import { toActionError } from "@/shared/lib/action-error";
import type { ActionResult } from "@/features/auth/schemas/auth";
import { checkPayment, checkRefunds, markReviewed, requestRefund } from "@/features/payments/services/staff-payments.service";

async function run(work: () => Promise<string>): Promise<ActionResult> {
  let message: string;
  try {
    message = await work();
  } catch (e) {
    return toActionError(e);
  }
  refresh();
  return { ok: true, message };
}

export async function refundPaymentAction(paymentId: string, amount: string, reason: string): Promise<ActionResult> {
  return run(() => requestRefund({ paymentId, amount, reason }));
}

export async function checkPaymentAction(paymentId: string): Promise<ActionResult> {
  return run(() => checkPayment(paymentId));
}

export async function markReviewedAction(paymentId: string): Promise<ActionResult> {
  return run(async () => {
    await markReviewed(paymentId);
    return "Marked as handled.";
  });
}

export async function checkRefundsAction(paymentId: string): Promise<ActionResult> {
  return run(() => checkRefunds(paymentId));
}
