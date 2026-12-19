import { z } from "zod";

const optionalText = (max: number) => z.string().trim().max(max).optional().or(z.literal(""));
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a valid date.");

export const enquirySchema = z
  .object({
    name: z.string().trim().min(1, "Enter your name.").max(120, "Use at most 120 characters."),
    phone: z.string().trim().regex(/^\+?[0-9][0-9 -]{6,18}$/, "Enter a valid phone number."),
    email: z.union([z.literal(""), z.email("Enter a valid email address.").max(254)]).optional(),
    checkIn: z.union([z.literal(""), isoDate]).optional(),
    checkOut: z.union([z.literal(""), isoDate]).optional(),
    guests: z.union([z.literal(""), z.coerce.number().int().min(1, "At least 1 guest.").max(30, "At most 30 guests.")]).optional(),
    message: z.string().trim().min(1, "Write a short message.").max(2000, "Use at most 2000 characters."),
    /** Honeypot: real visitors never see or fill this. */
    website: optionalText(200),
  })
  .refine((v) => !v.checkIn || !v.checkOut || v.checkOut > v.checkIn, { path: ["checkOut"], message: "Check-out must be after check-in." });

export type EnquiryInput = z.input<typeof enquirySchema>;
export type EnquiryValues = z.output<typeof enquirySchema>;
