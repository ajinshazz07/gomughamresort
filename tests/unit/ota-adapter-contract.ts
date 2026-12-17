import { describe, expect, it } from "vitest";
import type { ChannelManagerAdapter } from "@/features/ota/services/ota-adapter.interface";
import { OtaPayloadError } from "@/features/ota/services/ota-errors";
import { otaReservationEventSchema } from "@/features/ota/schemas/reservation-schema";

/** Every channel manager adapter must pass this. `sign` returns the headers a genuine provider call carries. */
export function runAdapterContract(
  name: string,
  makeAdapter: () => ChannelManagerAdapter,
  sign: (body: string, secret: string) => Headers,
  sampleBody: string,
) {
  describe(`${name} adapter contract`, () => {
    const secret = "contract-test-secret";

    it("accepts a genuine signature", () => {
      expect(makeAdapter().webhookSignatureOk(sampleBody, sign(sampleBody, secret), secret)).toBe(true);
    });

    it("rejects a forged signature", () => {
      expect(makeAdapter().webhookSignatureOk(sampleBody, sign(sampleBody, "another-secret"), secret)).toBe(false);
    });

    it("rejects a body changed after signing", () => {
      expect(makeAdapter().webhookSignatureOk(`${sampleBody} `, sign(sampleBody, secret), secret)).toBe(false);
    });

    it("rejects a missing signature", () => {
      expect(makeAdapter().webhookSignatureOk(sampleBody, new Headers(), secret)).toBe(false);
    });

    it("reads no property id from garbage", () => {
      expect(makeAdapter().propertyIdFrom("not json at all")).toBeNull();
      expect(makeAdapter().propertyIdFrom("{}")).toBeNull();
    });

    it("reads the property id from the sample", () => {
      expect(makeAdapter().propertyIdFrom(sampleBody)).toEqual(expect.any(String));
    });

    it("throws OtaPayloadError when events cannot be parsed", () => {
      expect(() => makeAdapter().parseEvents("not json at all")).toThrow(OtaPayloadError);
    });

    it("turns every event in the sample into the internal format", () => {
      const events = makeAdapter().parseEvents(sampleBody);
      for (const event of events) expect(otaReservationEventSchema.safeParse(event).success).toBe(true);
    });
  });
}
