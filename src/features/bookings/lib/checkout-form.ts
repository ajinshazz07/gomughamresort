import { z } from "zod";
import { guestDetailsFields, type GuestDetails } from "@/features/bookings/schemas/schemas";

export const COUNTRY_CODES: [string, string][] = [
  ["+91", "India"], ["+1", "US / Canada"], ["+44", "UK"], ["+971", "UAE"], ["+966", "Saudi Arabia"], ["+974", "Qatar"],
  ["+965", "Kuwait"], ["+968", "Oman"], ["+61", "Australia"], ["+65", "Singapore"], ["+60", "Malaysia"], ["+49", "Germany"],
  ["+33", "France"], ["+39", "Italy"], ["+7", "Russia"], ["+94", "Sri Lanka"], ["+960", "Maldives"],
];

export const ARRIVAL_TIMES = ["14:00 - 16:00", "16:00 - 18:00", "18:00 - 20:00", "After 20:00", "Not sure yet"];
export const OCCASIONS = ["Birthday", "Anniversary", "Honeymoon", "Family holiday", "Something else"];

/** A saved number as the form shows it. An unlisted country code stays in the number box, with no code chosen. */
export function splitPhone(phone: string): { countryCode: string; phoneNumber: string } {
  const value = phone.trim();
  if (!value.startsWith("+")) return { countryCode: "+91", phoneNumber: value };
  const match = COUNTRY_CODES.map(([code]) => code).sort((a, b) => b.length - a.length).find((code) => value.startsWith(code));
  return match ? { countryCode: match, phoneNumber: value.slice(match.length).trim() } : { countryCode: "", phoneNumber: value };
}

type Preferences = { arrivalTime: string; occasion: string; dietary: string; specialRequests: string };

/** The optional preferences are saved with the special requests: the database keeps one text field for both. */
export function composeRequests(p: Preferences): string {
  const lines = [["Arrival", p.arrivalTime], ["Occasion", p.occasion], ["Dietary", p.dietary]]
    .filter(([, v]) => v.trim())
    .map(([k, v]) => `${k}: ${v.trim()}`);
  if (p.specialRequests.trim()) lines.push(p.specialRequests.trim());
  return lines.join("\n");
}

const joinPhone = (countryCode: string, phoneNumber: string) => [countryCode, phoneNumber.trim()].filter(Boolean).join(" ");

export const checkoutFormSchema = z
  .object({
    guestName: guestDetailsFields.guestName,
    guestEmail: guestDetailsFields.guestEmail,
    countryCode: z.string(),
    phoneNumber: z.string().trim(),
    arrivalTime: z.string(),
    occasion: z.string(),
    dietary: z.string().trim().max(100, "Use at most 100 characters."),
    specialRequests: z.string().trim(),
  })
  .superRefine((v, ctx) => {
    const phone = guestDetailsFields.guestPhone.safeParse(joinPhone(v.countryCode, v.phoneNumber));
    if (!phone.success) ctx.addIssue({ code: "custom", path: ["phoneNumber"], message: "Enter a valid phone number." });
    if (composeRequests(v).length > 500) {
      ctx.addIssue({ code: "custom", path: ["specialRequests"], message: "Shorten your requests: with your preferences they can be 500 characters." });
    }
  });
export type CheckoutForm = z.infer<typeof checkoutFormSchema>;

export function toGuestDetails(bookingId: string, v: CheckoutForm): GuestDetails {
  return {
    bookingId,
    guestName: v.guestName,
    guestEmail: v.guestEmail,
    guestPhone: joinPhone(v.countryCode, v.phoneNumber),
    specialRequests: composeRequests(v),
  };
}
