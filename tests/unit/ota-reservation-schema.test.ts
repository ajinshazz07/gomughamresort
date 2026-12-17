import { describe, expect, it } from "vitest";
import { otaReservationEventSchema } from "@/features/ota/schemas/reservation-schema";

const valid = {
  externalEventId: "EV-1",
  kind: "new",
  externalReservationId: "BC-123",
  channel: "booking_com",
  occurredAt: "2026-12-17T10:00:00Z",
  externalRoomId: "R1",
  externalRateId: "P1",
  checkIn: "2026-12-20",
  checkOut: "2026-12-22",
  rooms: 1,
  adults: 2,
  children: 0,
  guest: { name: "Asha Nair", email: "asha@example.com", phone: null },
  totalMinor: 1_000_000,
  taxMinor: 120_000,
  currency: "INR",
  paymentModel: "ota_collect",
};

describe("otaReservationEventSchema", () => {
  it("accepts a full valid event", () => {
    expect(otaReservationEventSchema.safeParse(valid).success).toBe(true);
  });

  it("rejects an unknown kind", () => {
    expect(otaReservationEventSchema.safeParse({ ...valid, kind: "updated" }).success).toBe(false);
  });

  it("rejects a negative total", () => {
    expect(otaReservationEventSchema.safeParse({ ...valid, totalMinor: -1 }).success).toBe(false);
  });

  it("rejects an empty reservation id", () => {
    expect(otaReservationEventSchema.safeParse({ ...valid, externalReservationId: "" }).success).toBe(false);
  });

  it("rejects a date that is not YYYY-MM-DD", () => {
    expect(otaReservationEventSchema.safeParse({ ...valid, checkIn: "20/12/2026" }).success).toBe(false);
    expect(otaReservationEventSchema.safeParse({ ...valid, checkIn: "2026-13-40" }).success).toBe(false);
  });

  it("leaves business limits to the database, so they come back as readable outcomes", () => {
    const parsed = otaReservationEventSchema.safeParse({
      ...valid,
      rooms: 6,
      adults: 25,
      currency: "USD",
      guest: { name: "", email: null, phone: null },
    });
    expect(parsed.success).toBe(true);
  });
});
