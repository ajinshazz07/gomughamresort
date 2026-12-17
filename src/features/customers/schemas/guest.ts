import { z } from "zod";

/** Same name and phone rules as customer sign-up (registerSchema). */
export const guestSchema = z.object({
  fullName: z.string().trim().min(2, "Enter the guest's full name.").max(100, "Use at most 100 characters."),
  phone: z
    .string()
    .trim()
    .max(20, "Use at most 20 characters.")
    .regex(/^(\+?[0-9][0-9 -]{6,18})?$/, "Enter a valid phone number."),
});
export type GuestInput = z.infer<typeof guestSchema>;
