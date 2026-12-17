"use server";

import { updateTag } from "next/cache";
import { toActionError } from "@/shared/lib/action-error";
import type { SettingsInput } from "@/features/admin/schemas/settings";
import type { ActionResult } from "@/features/auth/schemas/auth";
import { updateSettings } from "@/features/admin/services/settings.service";

export async function updateSettingsAction(values: SettingsInput): Promise<ActionResult> {
  try {
    const { changed } = await updateSettings(values);
    if (!changed.length) return { ok: true, message: "Nothing changed." };
    updateTag("cms");
    return { ok: true, message: "Settings saved." };
  } catch (e) {
    return toActionError(e);
  }
}
