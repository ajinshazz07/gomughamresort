"use server";

import { refresh } from "next/cache";
import { toActionError } from "@/shared/lib/action-error";
import type { BulkInventoryInput } from "@/features/rooms/schemas/schemas";
import type { ActionResult } from "@/features/auth/schemas/auth";
import { applyBulkInventory } from "@/features/inventory/services/inventory.service";

export async function applyBulkInventoryAction(values: BulkInventoryInput): Promise<ActionResult> {
  try {
    const { changedDays } = await applyBulkInventory(values);
    refresh();
    return { ok: true, message: `Updated ${changedDays === 1 ? "1 day" : `${changedDays} days`}.` };
  } catch (e) {
    return toActionError(e);
  }
}
