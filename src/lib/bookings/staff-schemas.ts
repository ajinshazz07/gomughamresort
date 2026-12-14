import { z } from "zod";
import { guestDetailsFields, holdRequestSchema } from "./schemas";

export const cancelReasonSchema = z.string().trim().min(1, "Give a reason (up to 500 characters).").max(500, "Give a reason (up to 500 characters).");
export const staffNoteSchema = z.string().trim().max(500, "Use at most 500 characters.").default("");
export const roomIdsSchema = z.array(z.guid()).min(1, "Choose the rooms to assign.").max(5, "Choose at most 5 rooms.");


/** A walk-in or phone booking: the stay, then the guest. Email is optional at the desk. Idempotent, like every form schema. */
export const staffBookingSchema = holdRequestSchema.extend({
  source: z.enum(["walk_in", "phone"], "Choose Walk-in or Phone."),
  guestName: guestDetailsFields.guestName,
  guestEmail: z
    .string()
    .trim()
    .max(254, "Use at most 254 characters.")
    .refine((v) => v === "" || z.email().safeParse(v).success, "Enter a valid email address.")
    .default(""),
  guestPhone: guestDetailsFields.guestPhone,
  specialRequests: guestDetailsFields.specialRequests,
});
export type StaffBookingInput = z.infer<typeof staffBookingSchema>;
