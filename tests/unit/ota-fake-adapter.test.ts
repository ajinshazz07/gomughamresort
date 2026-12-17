import { afterEach, describe, expect, it, vi } from "vitest";
import { createHmac } from "node:crypto";
import { adapterFor, connectionSecret } from "@/features/ota/services/adapters";
import { FakeAdapter } from "@/features/ota/services/fake.adapter";
import { OtaConfigError, OtaPayloadError } from "@/features/ota/services/ota-errors";
import type { OtaSyncPayload } from "@/features/ota/services/ota-adapter.interface";
import { runAdapterContract } from "./ota-adapter-contract";

const event = {
  externalEventId: "EV-1",
  kind: "new",
  externalReservationId: "BC-1",
  channel: "booking_com",
  occurredAt: "2026-12-17T10:00:00Z",
  externalRoomId: "R1",
  externalRateId: "P1",
  checkIn: "2026-12-20",
  checkOut: "2026-12-22",
  rooms: 1,
  adults: 2,
  children: 0,
  guest: { name: "Asha Nair", email: null, phone: null },
  totalMinor: 100000,
  taxMinor: 0,
  currency: "INR",
  paymentModel: "ota_collect",
};
const sampleBody = JSON.stringify({ propertyId: "PROP-1", events: [event] });
const sign = (body: string, secret: string) => new Headers({ "x-ota-signature": createHmac("sha256", secret).update(body).digest("hex") });

runAdapterContract("fake", () => new FakeAdapter(), sign, sampleBody);

function payload(externalRoomId: string): OtaSyncPayload {
  return {
    action: "availability",
    connectionId: "c1",
    propertyExternalId: "PROP-1",
    mappings: [{ externalRoomId, externalRateId: "P1" }],
    days: [{ date: "2026-12-20", available: 2 }, { date: "2026-12-21", available: 1 }],
  };
}
describe("fake adapter", () => {
  it("parses a body with no events (a ping) into nothing", () => {
    expect(new FakeAdapter().parseEvents(JSON.stringify({ propertyId: "PROP-1", events: [] }))).toEqual([]);
  });

  it("keeps a bad event as an invalid entry so the others in the message still count", () => {
    const body = JSON.stringify({ propertyId: "PROP-1", events: [event, { ...event, externalEventId: "EV-BAD", kind: "updated" }, "nonsense"] });
    const parsed = new FakeAdapter().parseEvents(body);
    expect(parsed).toHaveLength(3);
    expect(parsed[0]).toEqual(event);
    expect(parsed[1]).toMatchObject({ invalid: true, externalEventId: "EV-BAD", reason: "Event is not valid: kind." });
    expect(parsed[2]).toMatchObject({ invalid: true, reason: "Event is not valid: event." });
    expect((parsed[2] as { externalEventId: string }).externalEventId).toMatch(/^invalid-[0-9a-f]{32}$/);
  });

  it("refuses a body that is not a channel manager message", () => {
    expect(() => new FakeAdapter().parseEvents(JSON.stringify({ propertyId: "PROP-1" }))).toThrow(OtaPayloadError);
  });

  it("pushes successfully", async () => {
    expect(await new FakeAdapter().push(payload("R1"))).toEqual({ ok: true, summary: "fake: 2 days" });
  });

  it("a fail- room is a retryable failure", async () => {
    expect(await new FakeAdapter().push(payload("fail-R1"))).toEqual({
      ok: false,
      retryable: true,
      summary: "fake: channel manager unavailable",
    });
  });

  it("a reject- room is not retryable", async () => {
    expect(await new FakeAdapter().push(payload("reject-R1"))).toEqual({ ok: false, retryable: false, summary: "fake: rejected" });
  });
});

describe("adapterFor", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("returns the fake adapter outside production", () => {
    expect(adapterFor("fake").provider).toBe("fake");
  });

  it("refuses the fake adapter when VERCEL_ENV is production", () => {
    vi.stubEnv("VERCEL_ENV", "production");
    expect(() => adapterFor("fake")).toThrow(new OtaConfigError("The fake channel manager cannot run in production."));
  });

  it("refuses the fake adapter when NODE_ENV is production (Hostinger sets no VERCEL_ENV)", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VERCEL_ENV", "");
    expect(() => adapterFor("fake")).toThrow(OtaConfigError);
  });

  it("refuses an unknown channel manager", () => {
    expect(() => adapterFor("nope")).toThrow(new OtaConfigError("Unknown channel manager: nope"));
  });
});

describe("connectionSecret", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("reads the named variable", () => {
    vi.stubEnv("OTA_TEST_SECRET", "abc");
    expect(connectionSecret("OTA_TEST_SECRET")).toBe("abc");
  });

  it("refuses names that are not OTA_ variables", () => {
    expect(() => connectionSecret("OTA_X; rm")).toThrow(OtaConfigError);
    expect(() => connectionSecret("PATH")).toThrow(OtaConfigError);
  });

  it("says when the variable is empty", () => {
    vi.stubEnv("OTA_EMPTY_SECRET", "");
    expect(() => connectionSecret("OTA_EMPTY_SECRET")).toThrow(new OtaConfigError("Secret OTA_EMPTY_SECRET is not set."));
  });
});
