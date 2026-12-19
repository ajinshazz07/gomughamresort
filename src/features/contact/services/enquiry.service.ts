import "server-only";
import { createAdminClient } from "@/server/supabase/admin";
import { mailer } from "@/server/notifications/mailer";
import { UserFacingError } from "@/shared/lib/action-error";
import { getPublicSettings } from "@/features/cms/services/public-cms.service";
import { enquirySchema, type EnquiryInput } from "../schemas/enquiry";

export type EnquiryOutcome = { saved: boolean };

/**
 * Validates and stores a contact-form enquiry, then emails the resort and (when an address was given) the guest.
 * The caller has already rate-limited. A failed email never undoes the saved enquiry.
 */
export async function submitEnquiry(input: EnquiryInput): Promise<EnquiryOutcome> {
  const parsed = enquirySchema.safeParse(input);
  if (!parsed.success) throw new UserFacingError(parsed.error.issues[0]?.message ?? "Please check the form.");
  const v = parsed.data;
  // The honeypot is filled only by bots: pretend it worked and store nothing.
  if (v.website) return { saved: false };

  const { error } = await createAdminClient().from("enquiries").insert({
    name: v.name,
    phone: v.phone,
    email: v.email || null,
    check_in: v.checkIn || null,
    check_out: v.checkOut || null,
    guests: v.guests === "" || v.guests === undefined ? null : v.guests,
    message: v.message,
  });
  if (error) throw error;

  await sendEnquiryEmails(v).catch((e) => console.error("enquiry email failed", e instanceof Error ? e.message : e));
  return { saved: true };
}

async function sendEnquiryEmails(v: ReturnType<typeof enquirySchema.parse>): Promise<void> {
  const settings = await getPublicSettings();
  const m = mailer();
  if (!m) {
    console.info("enquiry email skipped (no SMTP_HOST)");
    return;
  }
  const resort = settings.resort_name || "the resort";
  const details = [
    `Name: ${v.name}`,
    `Phone: ${v.phone}`,
    v.email ? `Email: ${v.email}` : null,
    v.checkIn ? `Check-in: ${v.checkIn}` : null,
    v.checkOut ? `Check-out: ${v.checkOut}` : null,
    v.guests !== "" && v.guests !== undefined ? `Guests: ${v.guests}` : null,
    "",
    v.message,
  ].filter((l): l is string => l !== null).join("\n");

  if (settings.email) {
    await m.transport.sendMail({
      from: m.from,
      to: settings.email,
      replyTo: v.email || undefined,
      subject: `New website enquiry from ${v.name}`,
      text: `A guest sent an enquiry through the website.\n\n${details}\n\nIt is also listed under Enquiries in the admin panel.`,
    });
  }
  if (v.email) {
    await m.transport.sendMail({
      from: m.from,
      to: v.email,
      replyTo: settings.email || undefined,
      subject: `We received your enquiry — ${resort}`,
      text: `Dear ${v.name},\n\nThank you for contacting ${resort}. We have your message and will reply soon.\n\nYour message:\n\n${details}\n\nWarm regards,\n${resort}`,
    });
  }
}
