import { expect, test, type Page } from "@playwright/test";
import { createPendingBooking } from "./helpers/booking-setup";
import { auditRows, createTestRoomType, resortDate } from "./helpers/rooms";
import { loginAsStaff } from "./helpers/staff";

async function roomsLeft(page: Page, roomTypeId: string, checkIn: string, checkOut: string): Promise<number> {
  const res = await page.request.get(`/api/availability?${new URLSearchParams({ checkIn, checkOut, adults: "2" })}`, {
    headers: { "x-real-ip": `198.51.100.${Math.floor(Math.random() * 250)}` },
  });
  const { offers } = (await res.json()) as { offers: { roomTypeId: string; roomsLeft: number }[] };
  return offers.find((o) => o.roomTypeId === roomTypeId)?.roomsLeft ?? 0;
}

const box = (page: Page, name: string) => page.getByRole("textbox", { name, exact: true });

test("front desk takes a phone booking: confirmed at once, audited, availability drops", async ({ page }) => {
  const rt = await createTestRoomType({ rooms: 1 });
  const checkIn = resortDate(5);
  const checkOut = resortDate(7);
  const staff = await loginAsStaff(page, "front_desk");
  await page.goto("/admin/bookings");
  await page.getByRole("link", { name: "New booking" }).click();
  await expect(page.getByRole("heading", { name: "New booking" })).toBeVisible();

  await page.getByLabel("Check-in").fill(checkIn);
  await page.getByLabel("Check-out").fill(checkOut);
  await page.getByLabel("Adults").fill("2");
  await page.getByRole("button", { name: "Search" }).click();
  const offer = page.getByRole("row").filter({ hasText: rt.name });
  await expect(offer).toContainText("₹12,600");
  await offer.getByRole("link", { name: "Choose" }).click();

  await expect(page.getByText(`${rt.name}, Room only`)).toBeVisible();
  await box(page, "Full name").fill("Walk In Guest");
  await box(page, "Phone").fill("+91 98470 66666");
  await page.getByRole("radio", { name: "Phone" }).check();
  await page.getByRole("button", { name: "Create booking" }).click();

  await expect(page).toHaveURL(/\/admin\/bookings\/KR-[A-Z2-9]{6}$/);
  const reference = page.url().split("/").at(-1)!;
  await expect(page.getByText("Confirmed", { exact: true }).filter({ visible: true })).toBeVisible();
  await expect(page.getByText("Source: Phone")).toBeVisible();
  await expect(page.getByText("Walk In Guest")).toBeVisible();
  expect(await roomsLeft(page, rt.id, checkIn, checkOut)).toBe(0);
  const audits = await auditRows("booking.created", staff.id);
  expect(audits).toHaveLength(1);
  expect(audits[0].metadata).toEqual({ reference, from: null, to: "confirmed" });
});

test("the last room going while the form is open: a clear sold-out message", async ({ page, request }) => {
  const rt = await createTestRoomType({ rooms: 1 });
  await loginAsStaff(page, "manager");
  await page.goto(`/admin/bookings/new?checkIn=${resortDate(10)}&checkOut=${resortDate(12)}&adults=2&ratePlanId=${rt.ratePlanId}`);
  await box(page, "Full name").fill("Too Late");
  await box(page, "Phone").fill("+91 98470 77777");
  await createPendingBooking(request, rt.ratePlanId, 10, 2); // someone online takes it first
  await page.getByRole("button", { name: "Create booking" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Sorry, those dates just sold out. Please choose another room or dates." })).toBeVisible();
});

test("an editor cannot open the new booking page", async ({ page }) => {
  await loginAsStaff(page, "editor");
  await page.goto("/admin/bookings/new");
  await expect(page).toHaveURL(/\/admin\/dashboard\?error=forbidden$/);
});
