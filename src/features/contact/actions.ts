"use server";

import { headers } from "next/headers";
import { clientAddress, underRateLimit } from "@/server/security/rate-limit";
import { toActionError } from "@/shared/lib/action-error";
import type { ActionResult } from "@/features/auth/schemas/auth";
import type { EnquiryInput } from "./schemas/enquiry";
import { submitEnquiry } from "./services/enquiry.service";

/** Public contact form. Limited per address (5 a minute) and per phone number (3 an hour). */
export async function sendEnquiryAction(values: EnquiryInput): Promise<ActionResult> {
  try {
    const ip = clientAddress(await headers());
    const phoneKey = String(values?.phone ?? "").replace(/\D/g, "").slice(0, 20) || "none";
    const [ipOk, phoneOk] = await Promise.all([
      underRateLimit(`enquiry:ip:${ip}`, 5, 60),
      underRateLimit(`enquiry:phone:${phoneKey}`, 3, 3600),
    ]);
    if (!ipOk || !phoneOk) return { ok: false, error: "Too many messages. Please wait a little or use WhatsApp." };
    await submitEnquiry(values);
    return { ok: true, message: "Thank you. We have your message and will reply soon." };
  } catch (e) {
    return toActionError(e);
  }
}
