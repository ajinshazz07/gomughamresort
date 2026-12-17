"use server";

import { refresh, updateTag } from "next/cache";
import { toActionError } from "@/shared/lib/action-error";
import type { BulkRateInput, RatePlanInput } from "@/features/rooms/schemas/schemas";
import type { ActionResult } from "@/features/auth/schemas/auth";
import { applyBulkRates, clearRates, createRatePlan, updateRatePlan } from "@/features/rates/services/rates.service";

// Prices and inventory reach guests only through the uncached availability API, so rate changes refresh
// the admin view only. Plan names, meal plans and policies are on the cached public room pages: tag 'rooms'.

const days = (n: number) => (n === 1 ? "1 day" : `${n} days`);

export async function createRatePlanAction(values: RatePlanInput): Promise<ActionResult> {
  try {
    await createRatePlan(values);
    updateTag("rooms");
    return { ok: true, message: "Rate plan added." };
  } catch (e) {
    return toActionError(e);
  }
}

export async function updateRatePlanAction(id: string, values: RatePlanInput): Promise<ActionResult> {
  try {
    await updateRatePlan(id, values);
    updateTag("rooms");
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
