"use server";

import { refresh } from "next/cache";
import { toActionError } from "@/shared/lib/action-error";
import type { ActionResult } from "@/features/auth/schemas/auth";
import { setEnquiryHandled } from "@/features/contact/services/enquiries-admin.service";

export async function setEnquiryHandledAction(id: string, handled: boolean): Promise<ActionResult> {
  try {
    await setEnquiryHandled(id, handled);
    refresh();
    return { ok: true };
  } catch (e) {
    return toActionError(e);
  }
}
