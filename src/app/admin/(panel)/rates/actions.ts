"use server";

import { refresh } from "next/cache";
import { toActionError } from "@/lib/action-error";
import type { BulkRateInput, RatePlanInput } from "@/lib/rooms/schemas";
import type { ActionResult } from "@/lib/validation/auth";
import { applyBulkRates, clearRates, createRatePlan, updateRatePlan } from "@/services/pricing/rates.service";

// Public prices come from the uncached availability API, so these refresh the admin view only.

const days = (n: number) => (n === 1 ? "1 day" : `${n} days`);

export async function createRatePlanAction(values: RatePlanInput): Promise<ActionResult> {
  try {
    await createRatePlan(values);
    refresh();
    return { ok: true, message: "Rate plan added." };
  } catch (e) {
    return toActionError(e);
  }
}

export async function updateRatePlanAction(id: string, values: RatePlanInput): Promise<ActionResult> {
  try {
    await updateRatePlan(id, values);
    refresh();
    return { ok: true, message: "Saved." };
  } catch (e) {
    return toActionError(e);
  }
}

export async function applyBulkRatesAction(values: BulkRateInput): Promise<ActionResult> {
  try {
    const { changedDays } = await applyBulkRates(values);
    refresh();
    return { ok: true, message: `Updated ${days(changedDays)}.` };
  } catch (e) {
    return toActionError(e);
  }
}

export async function clearRatesAction(ratePlanId: string, from: string, to: string, weekdays: number[]): Promise<ActionResult> {
  try {
    const { clearedDays } = await clearRates(ratePlanId, from, to, weekdays);
    refresh();
    return { ok: true, message: `Removed rates for ${days(clearedDays)}.` };
  } catch (e) {
    return toActionError(e);
  }
}
