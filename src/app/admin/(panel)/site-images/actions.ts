"use server";

import { updateTag } from "next/cache";
import { toActionError } from "@/shared/lib/action-error";
import type { ActionResult } from "@/features/auth/schemas/auth";
import { setSiteImage } from "@/features/cms/services/site-images-admin.service";

export async function setSiteImageAction(slot: string, mediaId: string | null): Promise<ActionResult> {
  try {
    await setSiteImage(slot, mediaId);
    updateTag("cms");
    return { ok: true, message: mediaId ? "Photo changed. It is live on the website." : "Back to the original photo." };
  } catch (e) {
    return toActionError(e);
  }
}
