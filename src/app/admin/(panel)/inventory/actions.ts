"use server";

import { refresh } from "next/cache";
import { toActionError } from "@/shared/lib/action-error";
import type { BulkInventoryInput } from "@/lib/rooms/schemas";
import type { ActionResult } from "@/lib/validation/auth";
import { applyBulkInventory } from "@/services/inventory/inventory.service";

export async function applyBulkInventoryAction(values: BulkInventoryInput): Promise<ActionResult> {
  try {
    const { changedDays } = await applyBulkInventory(values);
    refresh();
    return { ok: true, message: `Updated ${changedDays === 1 ? "1 day" : `${changedDays} days`}.` };
  } catch (e) {
    return toActionError(e);
  }
}
