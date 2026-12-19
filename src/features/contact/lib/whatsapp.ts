import type { EnquiryInput } from "../schemas/enquiry";

/** The plain-text message the guest sends on WhatsApp, built from whatever they have filled in so far. */
export function buildWhatsAppMessage(resortName: string, v: Partial<EnquiryInput>): string {
  const lines = [`Hello ${resortName}, I would like to make an enquiry.`];
  if (v.name?.trim()) lines.push(`Name: ${v.name.trim()}`);
  if (v.phone?.trim()) lines.push(`Phone: ${v.phone.trim()}`);
  if (v.email?.trim()) lines.push(`Email: ${v.email.trim()}`);
  if (v.checkIn) lines.push(`Check-in: ${v.checkIn}`);
  if (v.checkOut) lines.push(`Check-out: ${v.checkOut}`);
  if (v.guests !== undefined && String(v.guests) !== "") lines.push(`Guests: ${v.guests}`);
  if (v.message?.trim()) lines.push("", v.message.trim());
  return lines.join("\n");
}

/** wa.me link for a number kept as free text in the settings ("+91 98765 43210"); null when it has no digits. */
export function whatsAppUrl(number: string, text: string): string | null {
  const digits = number.replace(/\D/g, "");
  if (!digits) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}
