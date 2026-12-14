import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { createTestRoomType, resortDate, shortId } from "./helpers/rooms";
import { loginAsStaff } from "./helpers/staff";
import { serviceClient } from "./helpers/supabase-admin";

type Offer = { roomTypeId: string; nights: number; subtotalMinor: number; taxMinor: number; totalMinor: number; roomsLeft: number; currency: string; mealPlan: string };

const ip = () => `198.51.100.${Math.floor(Math.random() * 250) + 1}-${shortId()}`;

async function search(request: APIRequestContext, q: Record<string, string>, forwardedFor = ip()) {
  return request.get(`/api/availability?${new URLSearchParams(q)}`, { headers: { "x-forwarded-for": forwardedFor } });
}
async function offersFor(request: APIRequestContext, roomTypeId: string, q: Record<string, string>) {
  const res = await search(request, q);
  expect(res.status()).toBe(200);
  const body = (await res.json()) as { offers: Offer[] };
  return body.offers.filter((o) => o.roomTypeId === roomTypeId);
}

const stay = { checkIn: resortDate(11), checkOut: resortDate(14), adults: "2", children: "0", rooms: "1" };

test("a 3-night stay is priced from the nightly rates with GST", async ({ request }) => {
  const rt = await createTestRoomType({ rooms: 2, rateFrom: 10, rateDays: 11, priceMinor: 600000 });
  const res = await search(request, stay);
  expect(res.headers()["cache-control"]).toContain("no-store");
  const offers = (await res.json()).offers.filter((o: Offer) => o.roomTypeId === rt.id);
  expect(offers).toEqual([
    expect.objectContaining({ nights: 3, subtotalMinor: 1800000, taxMinor: 90000, totalMinor: 1890000, roomsLeft: 2, currency: "INR", mealPlan: "room_only" }),
  ]);
});

test("acceptance: closing rooms in the inventory admin removes the type from search", async ({ page, request }: { page: Page; request: APIRequestContext }) => {
  const rt = await createTestRoomType({ rooms: 2, rateFrom: 10, rateDays: 11 });
  expect(await offersFor(request, rt.id, stay)).toHaveLength(1);

  await loginAsStaff(page, "manager");
  await page.goto(`/admin/inventory?type=${rt.id}&month=${resortDate(12).slice(0, 7)}`);
  const form = page.getByRole("form", { name: "Change inventory" });
  await form.getByLabel("From", { exact: true }).fill(resortDate(12));
  await form.getByLabel("To", { exact: true }).fill(resortDate(12));
  await form.getByLabel("Out of order").fill("2");
  await form.getByRole("button", { name: "Apply to 1 day" }).click();
  await expect(form.getByRole("status")).toBeVisible();

  expect(await offersFor(request, rt.id, stay)).toHaveLength(0);
  expect(await offersFor(request, rt.id, { ...stay, checkIn: resortDate(13), checkOut: resortDate(15) })).toHaveLength(1);
});

test("bad searches get a 400 with a reason", async ({ request }) => {
  let res = await search(request, { ...stay, checkOut: stay.checkIn });
  expect(res.status()).toBe(400);
  expect(await res.json()).toEqual({ error: "Check-out must be after check-in." });

  res = await search(request, { ...stay, adults: "abc" });
  expect(res.status()).toBe(400);
  expect((await res.json()).error).toEqual(expect.any(String));
});

test("RF#5: a deactivated rate plan or room type stops being offered", async ({ request }) => {
  const a = await createTestRoomType({ rooms: 1, rateFrom: 10, rateDays: 11 });
  const b = await createTestRoomType({ rooms: 1, rateFrom: 10, rateDays: 11 });
  expect(await offersFor(request, a.id, stay)).toHaveLength(1);
  await serviceClient().from("rate_plans").update({ active: false }).eq("id", a.ratePlanId);
  expect(await offersFor(request, a.id, stay)).toHaveLength(0);
  await serviceClient().from("room_types").update({ active: false }).eq("id", b.id);
  expect(await offersFor(request, b.id, stay)).toHaveLength(0);
});

test("more than 60 searches a minute from one address are refused", async ({ request }) => {
  const who = ip();
  const q = { ...stay, checkIn: resortDate(1), checkOut: resortDate(2) };
  for (let i = 0; i < 60; i++) expect((await search(request, q, who)).status()).toBe(200);
  const res = await search(request, q, who);
  expect(res.status()).toBe(429);
  expect(res.headers()["retry-after"]).toBe("60");
  expect(await res.json()).toEqual({ error: "Too many searches. Try again in a minute." });
  expect((await search(request, q)).status()).toBe(200);
});

test("the limit follows the address the proxy saw, not one the client wrote", async ({ request }) => {
  const real = ip();
  const q = { ...stay, checkIn: resortDate(1), checkOut: resortDate(2) };
  const forged = () => ({ "x-forwarded-for": `${ip()}, ${real}`, "x-real-ip": real });
  for (let i = 0; i < 60; i++) expect((await request.get(`/api/availability?${new URLSearchParams(q)}`, { headers: forged() })).status()).toBe(200);
  expect((await request.get(`/api/availability?${new URLSearchParams(q)}`, { headers: forged() })).status()).toBe(429);
});
