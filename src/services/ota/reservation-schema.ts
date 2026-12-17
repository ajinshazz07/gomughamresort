import { z } from "zod";

// This schema checks shapes and types only. Business limits (5 rooms, 30 nights, 20 adults, INR, a guest
// name) are enforced by public.ota_apply_reservation, so they come back as readable event outcomes
// instead of a rejected webhook that the provider would retry forever.

const text = z.string().min(1).max(200);
const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().startsWith(value), "Not a real date.");
const count = z.number().int().min(0);

export const OTA_CHANNELS = ["booking_com", "agoda", "expedia", "makemytrip", "ota_other"] as const;

export const otaReservationEventSchema = z.object({
  externalEventId: text,
  kind: z.enum(["new", "modified", "cancelled"]),
  externalReservationId: text,
  channel: z.enum(OTA_CHANNELS),
  occurredAt: z.iso.datetime({ offset: true }),
  externalRoomId: text,
  externalRateId: text,
  checkIn: isoDate,
  checkOut: isoDate,
  rooms: count,
  adults: count,
  children: count,
  guest: z.object({
    name: z.string().max(200),
    email: z.string().max(200).nullable(),
    phone: z.string().max(200).nullable(),
  }),
  totalMinor: count,
  taxMinor: count,
  currency: z.string().min(1).max(10),
  paymentModel: z.enum(["ota_collect", "pay_at_property"]),
});

export type OtaReservationEvent = z.infer<typeof otaReservationEventSchema>;
