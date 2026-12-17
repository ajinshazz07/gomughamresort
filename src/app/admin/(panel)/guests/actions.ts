"use server";

import { refresh } from "next/cache";
import { toActionError } from "@/shared/lib/action-error";
import type { GuestInput } from "@/features/customers/schemas/guest";
import type { ActionResult } from "@/features/auth/schemas/auth";
import { updateGuest } from "@/features/customers/services/guests.service";

export async function updateGuestAction(id: string, values: GuestInput): Promise<ActionResult> {
  try {
    await updateGuest(id, values);
    refresh();
    return { ok: true, message: "Saved." };
  } catch (e) {
    return toActionError(e);
  }
}
