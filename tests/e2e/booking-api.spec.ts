import { expect, test } from "@playwright/test";
import { completeViaApi, createTestCustomerSession, getViaApi, holdViaApi } from "./helpers/bookings";
import { latestEmailFor } from "./helpers/mailpit";
import { createTestRoomType, resortDate, shortId } from "./helpers/rooms";

const stay = (ratePlanId: string, from = 5, nights = 2) => ({
  ratePlanId, checkIn: resortDate(from), checkOut: resortDate(from + nights), adults: 2, children: 0, rooms: 1,
});
const guest = { guestName: "Ann Mary", guestEmail: "ann@example.test", guestPhone: "+91 98470 11111", specialRequests: "Late arrival" };

test("a customer holds and completes a booking through the API with a Bearer token", async ({ request }) => {
  const rt = await createTestRoomType({ rooms: 1, priceMinor: 650000 });
  const me = await createTestCustomerSession();

  // RF#3: a price sent by the client is ignored
  const held = await holdViaApi(request, me.accessToken, { ...stay(rt.ratePlanId), totalMinor: 1 });
  expect(held.status()).toBe(201);
  expect(held.headers()["cache-control"]).toBe("no-store");
  const { booking } = await held.json();
  expect(booking.reference).toMatch(/^KR-[A-Z2-9]{6}$/);
  expect(booking).toMatchObject({ status: "hold", statusLabel: "Held", totalMinor: 1365000, subtotalMinor: 1300000, taxMinor: 65000, currency: "INR", nights: 2 });
  expect(Date.parse(booking.holdExpiresAt)).toBeGreaterThan(Date.now() + 14 * 60_000);

  const guestEmail = `ann+${shortId()}@example.test`;
  const done = await completeViaApi(request, me.accessToken, { bookingId: booking.id, ...guest, guestEmail });
  expect(done.status()).toBe(200);
  expect((await done.json()).booking).toMatchObject({ status: "pending_payment", statusLabel: "Waiting for payment", guestName: "Ann Mary", specialRequests: "Late arrival", canCancel: true });

  // the "received" email is sent after the booking is saved
  const mail = await latestEmailFor(guestEmail);
  expect(mail.subject).toBe(`Booking ${booking.reference} received`);
  expect(mail.text).toContain("Total ₹13,650 (incl. GST ₹650)");

  const got = await getViaApi(request, me.accessToken, booking.reference);
  expect(got.status()).toBe(200);
  expect((await got.json()).booking.id).toBe(booking.id);
});

test("RF#5: another customer gets 404 for my booking, by id and by reference", async ({ request }) => {
  const rt = await createTestRoomType({ rooms: 1 });
  const me = await createTestCustomerSession();
  const other = await createTestCustomerSession();
  const { booking } = await (await holdViaApi(request, me.accessToken, stay(rt.ratePlanId))).json();
  for (const key of [booking.id, booking.reference]) {
    const res = await getViaApi(request, other.accessToken, key);
    expect(res.status()).toBe(404);
    expect(await res.json()).toEqual({ error: "Booking not found." });
  }
  expect((await completeViaApi(request, other.accessToken, { bookingId: booking.id, ...guest })).status()).toBe(404);
});

test("signed-out, invalid and too-fast requests are refused", async ({ request }) => {
  const rt = await createTestRoomType({ rooms: 1 });
  const noToken = await request.post("/api/bookings/hold", { data: stay(rt.ratePlanId) });
  expect(noToken.status()).toBe(401);
  expect(await noToken.json()).toEqual({ error: "Sign in to book." });

  const me = await createTestCustomerSession();
  const bad = await holdViaApi(request, me.accessToken, { ...stay(rt.ratePlanId), checkOut: resortDate(5) });
  expect(bad.status()).toBe(400);
  expect((await bad.json()).error).toBe("Check-out must be after check-in.");

  for (let i = 0; i < 9; i++) await holdViaApi(request, me.accessToken, { ...stay(rt.ratePlanId), checkOut: resortDate(5) });
  const fast = await holdViaApi(request, me.accessToken, stay(rt.ratePlanId));
  expect(fast.status()).toBe(429);
  expect(fast.headers()["retry-after"]).toBe("60");
  expect(await fast.json()).toEqual({ error: "Too many booking attempts. Try again in a minute." });
});
