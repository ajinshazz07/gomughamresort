import { expect, test } from "@playwright/test";
import { createTestCustomerSession, holdViaApi } from "./helpers/bookings";
import { createTestRoomType, resortDate } from "./helpers/rooms";
import { serviceClient } from "./helpers/supabase-admin";

test("RF#1: 20 people asking for the last room at the same moment — exactly one gets it", async ({ request }) => {
  test.setTimeout(120_000);
  const rt = await createTestRoomType({ rooms: 1 });
  const people = await Promise.all(Array.from({ length: 20 }, () => createTestCustomerSession()));
  const body = { ratePlanId: rt.ratePlanId, checkIn: resortDate(8), checkOut: resortDate(10), adults: 2, children: 0, rooms: 1 };

  // 20 different people on 20 different networks, all at once.
  const net = Math.floor(Math.random() * 200);
  const responses = await Promise.all(people.map((p, i) => holdViaApi(request, p.accessToken, body, `10.${net}.${i}.1`)));
  const statuses = responses.map((r) => r.status()).sort();
  expect(statuses.filter((s) => s === 201)).toHaveLength(1);
  expect(statuses.filter((s) => s === 409)).toHaveLength(19);
  for (const r of responses.filter((r) => r.status() === 409)) {
    expect((await r.json()).error).toBe("Sorry, those dates just sold out. Please choose another room or dates.");
  }

  const { count } = await serviceClient().from("bookings").select("id", { count: "exact", head: true }).eq("room_type_id", rt.id);
  expect(count).toBe(1);
  const offers = await (await request.get(`/api/availability?${new URLSearchParams({ checkIn: body.checkIn, checkOut: body.checkOut, adults: "2" })}`,
    { headers: { "x-real-ip": `198.51.100.${Math.floor(Math.random() * 250)}` } })).json();
  expect(offers.offers.filter((o: { roomTypeId: string }) => o.roomTypeId === rt.id)).toHaveLength(0);
});
