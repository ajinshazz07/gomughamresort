import { z } from "zod";
import { availabilityQuerySchema } from "@/features/rooms/schemas/schemas";

// Both schemas are idempotent: the client sends parsed output and the server parses it again (Phase 3 ruling).

export const holdRequestSchema = availabilityQuerySchema.extend({
  ratePlanId: z.guid("Choose a room and plan."),
});
export type HoldRequest = z.infer<typeof holdRequestSchema>;

export const guestDetailsFields = {
  guestName: z.string().trim().min(2, "Enter the guest's full name.").max(100, "Use at most 100 characters."),
  guestEmail: z.string().trim().max(254, "Use at most 254 characters.").pipe(z.email("Enter a valid email address.")),
  guestPhone: z.string().trim().max(20, "Use at most 20 characters.").regex(/^\+?[0-9][0-9 -]{6,18}$/, "Enter a valid phone number."),
  specialRequests: z.string().trim().max(500, "Use at most 500 characters.").default(""),
};

export const guestDetailsSchema = z.object({ bookingId: z.guid("Booking not found."), ...guestDetailsFields });
export type GuestDetails = z.infer<typeof guestDetailsSchema>;
