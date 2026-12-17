"use server";

import { refresh } from "next/cache";
import { toActionError } from "@/shared/lib/action-error";
import type { GuestInput } from "@/lib/validation/guest";
import type { ActionResult } from "@/lib/validation/auth";
import { updateGuest } from "@/services/guests/guests.service";

export async function updateGuestAction(id: string, values: GuestInput): Promise<ActionResult> {
  try {
    await updateGuest(id, values);
    refresh();
    return { ok: true, message: "Saved." };
  } catch (e) {
    return toActionError(e);
  }
}
