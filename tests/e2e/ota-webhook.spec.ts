import { expect, test, type APIRequestContext } from "@playwright/test";
import { createTestConnection, mapRoom, otaBooking, otaEvent, otaEventRow, sendOtaWebhook, signOta } from "./helpers/ota";
import { createTestRoomType, resortDate, shortId } from "./helpers/rooms";
import { serviceClient } from "./helpers/supabase-admin";

async function roomsLeft(request: APIRequestContext, roomTypeId: string, checkIn: string, checkOut: string): Promise<number> {
  const q = new URLSearchParams({ checkIn, checkOut, adults: "2", children: "0", rooms: "1" });
  const res = await request.get(`/api/availability?${q}`, { headers: { "x-forwarded-for": `198.51.100.${Math.floor(Math.random() * 250) + 1}-${shortId()}` } });
  expect(res.status()).toBe(200);
  const offers = ((await res.json()) as { offers: { roomTypeId: string; roomsLeft: number }[] }).offers.filter((o) => o.roomTypeId === roomTypeId);
  return offers[0]?.roomsLeft ?? 0;
}

async function setup() {
  const rt = await createTestRoomType({ rooms: 3, rateFrom: 0, rateDays: 60 });
  const conn = await createTestConnection();
  await mapRoom(conn, rt.id, rt.ratePlanId, "R1", "P1");
  return { rt, conn };
}

test.describe("OTA webhook", () => {
  test("a signed new reservation becomes a confirmed Booking.com booking and takes a room", async ({ request }) => {
    const { rt, conn } = await setup();
    const before = await roomsLeft(request, rt.id, resortDate(10), resortDate(12));
    const event = otaEvent();

    const res = await sendOtaWebhook(request, conn, [event]);
    expect(res.status()).toBe(200);
    expect(res.headers()["cache-control"]).toBe("no-store");
    const body = await res.json();
    expect(body.received).toBe(1);
    expect(body.results[0]).toMatchObject({ externalEventId: event.externalEventId, status: "processed" });

    const booking = await otaBooking(conn, event.externalReservationId);
    expect(booking).toMatchObject({ status: "confirmed", overbooked: false, total_minor: 1_000_000 });
    const { data: source } = await serviceClient().from("booking_sources").select("name").eq("id", booking!.source_id).single();
    expect(source?.name).toBe("Booking.com");
    expect(await roomsLeft(request, rt.id, resortDate(10), resortDate(12))).toBe(before - 1);
  });

  test("the same body sent 5 times at once creates one booking", async ({ request }) => {
    const { conn } = await setup();
    const event = otaEvent();
    const responses = await Promise.all(Array.from({ length: 5 }, () => sendOtaWebhook(request, conn, [event])));
    for (const r of responses) expect(r.status()).toBe(200);
    const statuses = (await Promise.all(responses.map((r) => r.json()))).map((b) => b.results[0].status as string);
    // every delivery reports the stored result; only one of them applied the event (one booking, one attempt, below)
    for (const s of statuses) expect(["processed", "duplicate"]).toContain(s);

    const { count } = await serviceClient().from("bookings").select("id", { count: "exact", head: true }).eq("ota_connection_id", conn.id);
    expect(count).toBe(1);
    // the event that made the booking still says so (a racing redelivery must not overwrite it)
    expect(await otaEventRow(conn, event.externalEventId)).toMatchObject({ processing_status: "processed", attempts: 1 });
  });

  test("new, then modified (new dates), then cancelled all apply and free both date ranges", async ({ request }) => {
    const { rt, conn } = await setup();
    const reservation = `BC-${shortId()}`;
    const t = Date.now();
    const created = otaEvent({ externalReservationId: reservation, occurredAt: new Date(t).toISOString() });
    const modified = otaEvent({ kind: "modified", externalReservationId: reservation, checkIn: resortDate(20), checkOut: resortDate(22), occurredAt: new Date(t + 1000).toISOString() });
    const cancelled = otaEvent({ kind: "cancelled", externalReservationId: reservation, occurredAt: new Date(t + 2000).toISOString() });

    for (const event of [created, modified, cancelled]) {
      const res = await sendOtaWebhook(request, conn, [event]);
      expect(res.status()).toBe(200);
      expect((await res.json()).results[0].status).toBe("processed");
    }
    expect(await otaBooking(conn, reservation)).toMatchObject({ status: "cancelled", check_in: resortDate(20) });
    expect(await roomsLeft(request, rt.id, resortDate(10), resortDate(12))).toBe(3);
    expect(await roomsLeft(request, rt.id, resortDate(20), resortDate(22))).toBe(3);
  });

  test("a forged signature gives 401 and nothing is stored", async ({ request }) => {
    const { conn } = await setup();
    const event = otaEvent();
    const res = await sendOtaWebhook(request, conn, [event], { signature: signOta("something else") });
    expect(res.status()).toBe(401);
    expect(await otaEventRow(conn, event.externalEventId)).toBeNull();
    expect(await otaBooking(conn, event.externalReservationId)).toBeNull();
  });

  test("an unknown property gives 404, and an unknown channel manager gives 404", async ({ request }) => {
    const { conn } = await setup();
    const res = await sendOtaWebhook(request, { ...conn, propertyId: "NO-SUCH-PROPERTY" }, [otaEvent()]);
    expect(res.status()).toBe(404);
    expect(await res.json()).toEqual({ error: "Unknown property." });
    const other = await sendOtaWebhook(request, { ...conn, provider: "nope" }, [otaEvent()]);
    expect(other.status()).toBe(404);
    expect(await other.json()).toEqual({ error: "Unknown channel manager." });
  });

  test("a paused connection still accepts reservations (pause only stops what we send)", async ({ request }) => {
    const { conn } = await setup();
    await serviceClient().from("ota_connections").update({ status: "paused" }).eq("id", conn.id);
    const event = otaEvent();
    const res = await sendOtaWebhook(request, conn, [event]);
    expect(res.status()).toBe(200);
    expect((await res.json()).results[0].status).toBe("processed");
    expect(await otaBooking(conn, event.externalReservationId)).not.toBeNull();
  });

  test("one invalid event does not lose the valid ones in the same message", async ({ request }) => {
    const { conn } = await setup();
    const good = otaEvent();
    const bad = { ...otaEvent({ externalEventId: `EV-BAD-${shortId()}` }), guest: { name: "x".repeat(300), email: null, phone: null } };
    const res = await sendOtaWebhook(request, conn, [good, bad]);
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.results.map((r: { status: string }) => r.status)).toEqual(["processed", "failed"]);
    expect(await otaBooking(conn, good.externalReservationId)).not.toBeNull();
    expect(await otaEventRow(conn, bad.externalEventId)).toMatchObject({ processing_status: "failed", outcome: "Event is not valid: guest.name." });
  });

  test("an unreadable body gives 400", async ({ request }) => {
    const { conn } = await setup();
    expect((await sendOtaWebhook(request, conn, [], { body: "not json" })).status()).toBe(400);
  });

  test("unmappable events are stored as failed, not 500", async ({ request }) => {
    const { conn } = await setup();
    const unmapped = otaEvent({ externalRoomId: "R9", externalRateId: "P9" });
    const tooMany = otaEvent({ rooms: 6 });
    const res = await sendOtaWebhook(request, conn, [unmapped, tooMany]);
    expect(res.status()).toBe(200);
    expect(await otaEventRow(conn, unmapped.externalEventId)).toMatchObject({ processing_status: "failed", outcome: "Room or rate not mapped: R9/P9." });
    expect(await otaEventRow(conn, tooMany.externalEventId)).toMatchObject({
      processing_status: "failed", outcome: "OTA reservation has 6 rooms; at most 5 are supported.",
    });
  });

  test("a ping (no events) is answered with 200 and received 0", async ({ request }) => {
    const { conn } = await setup();
    const res = await sendOtaWebhook(request, conn, []);
    expect(res.status()).toBe(200);
    expect(await res.json()).toMatchObject({ received: 0 });
  });
});
