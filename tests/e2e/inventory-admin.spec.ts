import { expect, test, type Page } from "@playwright/test";
import { auditRows, createTestRoomType, resortDate } from "./helpers/rooms";
import { loginAsStaff } from "./helpers/staff";
import { serviceClient } from "./helpers/supabase-admin";
import { createPendingBooking } from "./helpers/booking-setup";

function firstMondayOfMonthAfterNext(): string {
  const [y, m] = resortDate().split("-").map(Number);
  const d = new Date(Date.UTC(y, m + 1, 1));
  while (d.getUTCDay() !== 1) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}
const plus = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
const dayLabel = (date: string) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short", year: "numeric" })
    .format(new Date(`${date}T00:00:00Z`)).replaceAll(",", "");
const day = (page: Page, date: string) => page.getByRole("listitem", { name: dayLabel(date), exact: true });

async function applyInventory(page: Page, opts: { from: string; to: string; total?: "default" | string; outOfOrder?: string; adjustment?: string }) {
  const form = page.getByRole("form", { name: "Change inventory" });
  await form.getByLabel("From", { exact: true }).fill(opts.from);
  await form.getByLabel("To", { exact: true }).fill(opts.to);
  if (opts.total === undefined) await form.getByLabel("Total rooms").selectOption("unchanged");
  else if (opts.total === "default") await form.getByLabel("Total rooms").selectOption("default");
  else {
    await form.getByLabel("Total rooms").selectOption("set");
    await form.getByLabel("Number of rooms").fill(opts.total);
  }
  await form.getByLabel("Out of order").fill(opts.outOfOrder ?? "");
  await form.getByLabel("Adjustment").fill(opts.adjustment ?? "");
  await form.getByRole("button", { name: /^Apply/ }).click();
  await expect(form.getByRole("status")).toBeVisible();
}

test("availability is calculated from rooms, closures and adjustments", async ({ page }) => {
  const rt = await createTestRoomType({ rooms: 3, rateDays: 0 });
  const manager = await loginAsStaff(page, "manager");
  const mon = firstMondayOfMonthAfterNext();
  await page.goto(`/admin/inventory?type=${rt.id}&month=${mon.slice(0, 7)}`);

  for (const offset of [0, 5, 6, 9, 10]) await expect(day(page, plus(mon, offset)).getByText("Available 3")).toBeVisible();
  await expect(day(page, mon).getByText("Total 3 (default)")).toBeVisible();

  await applyInventory(page, { from: plus(mon, 5), to: plus(mon, 7), outOfOrder: "1" });
  await expect(day(page, plus(mon, 5)).getByText("Available 2")).toBeVisible();
  await expect(day(page, plus(mon, 7)).getByText("Out of order 1")).toBeVisible();

  await applyInventory(page, { from: plus(mon, 6), to: plus(mon, 6), adjustment: "-2" });
  await expect(day(page, plus(mon, 6)).getByText("Available 0")).toBeVisible();
  await expect(day(page, plus(mon, 6)).getByText("No rooms left")).toBeVisible();
  await expect(day(page, plus(mon, 6)).getByText("Adj. −2")).toBeVisible();

  // RF#4: more out of order than rooms never shows a negative number
  await applyInventory(page, { from: plus(mon, 9), to: plus(mon, 9), outOfOrder: "5" });
  await expect(day(page, plus(mon, 9)).getByText("Available 0")).toBeVisible();

  await applyInventory(page, { from: plus(mon, 10), to: plus(mon, 10), total: "1" });
  await expect(day(page, plus(mon, 10)).getByText("Available 1")).toBeVisible();
  await expect(day(page, plus(mon, 10)).getByText("Total 1", { exact: true })).toBeVisible();
  await applyInventory(page, { from: plus(mon, 10), to: plus(mon, 10), total: "default" });
  await expect(day(page, plus(mon, 10)).getByText("Available 3")).toBeVisible();
  const { data } = await serviceClient().from("daily_inventory").select("id").eq("room_type_id", rt.id).eq("stay_date", plus(mon, 10));
  expect(data).toHaveLength(0);

  expect(await auditRows("inventory.bulk_updated", manager.id)).toHaveLength(5);

  // retiring a physical room lowers the default total
  await page.goto("/admin/rooms");
  const label = `Status for room ${rt.roomNumbers[0]}`;
  await page.getByLabel(label).selectOption("retired");
  await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();
  await page.goto(`/admin/inventory?type=${rt.id}&month=${mon.slice(0, 7)}`);
  await expect(day(page, mon).getByText("Total 2 (default)")).toBeVisible();
  await expect(day(page, mon).getByText("Available 2")).toBeVisible();
});

test("front desk sees inventory read-only; an editor cannot open it", async ({ page, browser }) => {
  const rt = await createTestRoomType({ rooms: 2, rateDays: 0 });
  await loginAsStaff(page, "front_desk");
  await page.goto(`/admin/inventory?type=${rt.id}&month=${resortDate(1).slice(0, 7)}`);
  await expect(day(page, resortDate(1)).getByText("Available 2")).toBeVisible();
  await expect(page.getByRole("form", { name: "Change inventory" })).toHaveCount(0);

  const editorPage = await browser.newPage();
  await loginAsStaff(editorPage, "editor");
  await editorPage.goto("/admin/inventory");
  await expect(editorPage).toHaveURL(/\/admin\/dashboard\?error=forbidden$/);
  await editorPage.close();
});

test("a confirmed booking shows as booked on the inventory calendar", async ({ page, request }) => {
  const rt = await createTestRoomType({ rooms: 2 });
  const b = await createPendingBooking(request, rt.ratePlanId, 3, 2);
  await loginAsStaff(page, "manager");
  await page.goto(`/admin/bookings/${b.reference}`);
  await page.getByLabel("How was it paid?").fill("Cash at the desk");
  await page.getByRole("button", { name: "Confirm (paid at property)" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Booking confirmed." })).toBeVisible();

  await page.goto(`/admin/inventory?type=${rt.id}&month=${b.checkIn.slice(0, 7)}`);
  await expect(day(page, b.checkIn).getByText("Booked 1")).toBeVisible();
  await expect(day(page, b.checkIn).getByText("Available 1")).toBeVisible();
  if (plus(b.checkIn, 1).slice(0, 7) === b.checkIn.slice(0, 7)) await expect(day(page, plus(b.checkIn, 1)).getByText("Booked 1")).toBeVisible();
  if (b.checkOut.slice(0, 7) === b.checkIn.slice(0, 7)) await expect(day(page, b.checkOut).getByText("Available 2")).toBeVisible(); // check-out day is free
});
