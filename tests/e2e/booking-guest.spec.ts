import { expect, test, type Page } from "@playwright/test";
import { createTestRoomType, resortDate } from "./helpers/rooms";
import { createTestUser } from "./helpers/users";

async function logIn(page: Page, email: string, password: string) {
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
}

async function roomsLeft(page: Page, roomTypeId: string, checkIn: string, checkOut: string): Promise<number> {
  const res = await page.request.get(`/api/availability?${new URLSearchParams({ checkIn, checkOut, adults: "2" })}`, {
    headers: { "x-real-ip": `203.0.113.${Math.floor(Math.random() * 250)}` },
  });
  const { offers } = (await res.json()) as { offers: { roomTypeId: string; roomsLeft: number }[] };
  return offers.find((o) => o.roomTypeId === roomTypeId)?.roomsLeft ?? 0;
}

async function noSidewaysScroll(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
}

test("a guest searches, logs in, books, sees My bookings and cancels", async ({ page }) => {
  const rt = await createTestRoomType({ rooms: 2, priceMinor: 650000 });
  const me = await createTestUser({ role: "customer" });
  const checkIn = resortDate(6);
  const checkOut = resortDate(8);
  expect(await roomsLeft(page, rt.id, checkIn, checkOut)).toBe(2);

  // search while signed out
  await page.goto(`/book?checkIn=${checkIn}&checkOut=${checkOut}&adults=2`);
  await expect(page.getByRole("heading", { name: "Book your stay" })).toBeVisible();
  const offer = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: rt.name }) });
  await expect(offer).toContainText("₹13,650");
  await expect(offer).toContainText("for 2 nights, incl. GST");
  await expect(offer).toContainText("2 left");
  await offer.getByRole("button", { name: "Book" }).click();

  // sent to log in, then back to the same search
  await expect(page).toHaveURL(/\/login\?next=/);
  await logIn(page, me.email, me.password);
  await expect(page).toHaveURL(new RegExp(`/book\\?.*checkIn=${checkIn}`));
  await page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: rt.name }) }).getByRole("button", { name: "Book" }).click();

  // held: countdown and details form
  await expect(page).toHaveURL(/\/book\/KR-[A-Z2-9]{6}$/);
  const reference = page.url().split("/").at(-1)!;
  await expect(page.getByText(/Held for you until \d{2}:\d{2}/)).toBeVisible();
  await expect(page.getByRole("timer")).toHaveText(/1[45]:\d{2}|0\d:\d{2}/);
  // (the login page stays mounted but hidden after navigating, so ask for visible text boxes)
  await expect(page.getByRole("textbox", { name: "Full name" })).toHaveValue(me.fullName);
  await expect(page.getByRole("textbox", { name: "Email" })).toHaveValue(me.email);
  expect(await roomsLeft(page, rt.id, checkIn, checkOut)).toBe(1);
  await page.setViewportSize({ width: 390, height: 844 });
  await noSidewaysScroll(page);
  await page.setViewportSize({ width: 1280, height: 800 });

  await page.getByRole("textbox", { name: "Phone" }).fill("+91 98470 22222");
  await page.getByRole("textbox", { name: "Special requests" }).fill("Sea-facing if possible");
  await page.getByRole("button", { name: "Continue to payment" }).click();

  // My bookings: detail and list
  await expect(page).toHaveURL(new RegExp(`/my-bookings/${reference}$`));
  await expect(page.getByRole("heading", { name: `Booking ${reference}` })).toBeVisible();
  await expect(page.getByText("Waiting for payment", { exact: true }).first()).toBeVisible();
  await expect(page.getByText(/Waiting for payment until \d{2}:\d{2}/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Pay ₹13,650 now" })).toBeVisible();
  await expect(page.getByText("Sea-facing if possible")).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await noSidewaysScroll(page);
  await page.setViewportSize({ width: 1280, height: 800 });

  await page.goto("/my-bookings");
  const row = page.getByRole("listitem").filter({ hasText: reference });
  await expect(row).toContainText(rt.name);
  await expect(row).toContainText("Waiting for payment");
  await expect(row).toContainText("₹13,650");
  await row.getByRole("link", { name: reference }).click();

  // cancel gives the room back
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Cancel booking" }).click();
  await expect(page.getByText("Cancelled", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Cancel booking" })).toHaveCount(0);
  expect(await roomsLeft(page, rt.id, checkIn, checkOut)).toBe(2);
});

test("RF#5: another customer gets the 404 page for my booking", async ({ page, browser }) => {
  const rt = await createTestRoomType({ rooms: 1 });
  const me = await createTestUser({ role: "customer" });
  await page.goto("/login");
  await logIn(page, me.email, me.password);
  await expect(page).toHaveURL(/localhost:3000\/$/);
  await page.goto(`/book?checkIn=${resortDate(3)}&checkOut=${resortDate(4)}&adults=1`);
  await page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: rt.name }) }).getByRole("button", { name: "Book" }).click();
  await expect(page).toHaveURL(/\/book\/KR-/);
  const reference = page.url().split("/").at(-1)!;

  const other = await createTestUser({ role: "customer" });
  const ctx = await browser.newContext();
  const theirs = await ctx.newPage();
  await theirs.goto("/login");
  await logIn(theirs, other.email, other.password);
  await expect(theirs).toHaveURL(/localhost:3000\/$/);
  await theirs.goto("/my-bookings");
  await expect(theirs.getByText("You have no bookings yet.")).toBeVisible();
  for (const path of [`/my-bookings/${reference}`, `/book/${reference}`]) {
    const res = await theirs.goto(path);
    expect(res?.status()).toBe(404);
    await expect(theirs.getByText(reference)).toHaveCount(0);
  }
  await ctx.close();
});

test("bad searches explain themselves and the room page links to booking", async ({ page }) => {
  const rt = await createTestRoomType({ rooms: 1 });
  await page.goto(`/book?checkIn=${resortDate(5)}&checkOut=${resortDate(5)}&adults=2`);
  // (Next's route announcer is an empty role=alert too)
  await expect(page.getByRole("alert").filter({ hasText: /\S/ })).toHaveText("Check-out must be after check-in.");

  await page.goto(`/rooms/${rt.slug}`);
  await page.getByRole("link", { name: "Check availability" }).click();
  await expect(page).toHaveURL(new RegExp(`/book\\?roomType=${rt.slug}`));
  await expect(page.getByLabel("Check-in")).toHaveValue(resortDate(1));
  await expect(page.getByLabel("Check-out")).toHaveValue(resortDate(3));
  await expect(page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: rt.name }) })).toBeVisible();
  await expect(page.getByRole("banner").getByRole("link", { name: "Book" })).toBeVisible();
});
