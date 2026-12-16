import { expect, test, type Page } from "@playwright/test";
import { createPendingBooking } from "./helpers/booking-setup";
import { latestEmailFor } from "./helpers/mailpit";
import { auditRows, createTestRoomType, resortDate } from "./helpers/rooms";
import { loginAsStaff } from "./helpers/staff";
import { serviceClient } from "./helpers/supabase-admin";

const notice = (page: Page, text: string) => page.getByRole("status").filter({ hasText: text });
const problem = (page: Page, text: string) => page.getByRole("alert").filter({ hasText: text });
// (the previous admin page stays mounted but hidden, so only visible text counts)
const shown = (page: Page, text: string) => page.getByText(text, { exact: true }).filter({ visible: true });

async function roomsLeft(page: Page, roomTypeId: string, checkIn: string, checkOut: string): Promise<number> {
  const res = await page.request.get(`/api/availability?${new URLSearchParams({ checkIn, checkOut, adults: "2" })}`, {
    headers: { "x-real-ip": `198.51.100.${Math.floor(Math.random() * 250)}` },
  });
  const { offers } = (await res.json()) as { offers: { roomTypeId: string; roomsLeft: number }[] };
  return offers.find((o) => o.roomTypeId === roomTypeId)?.roomsLeft ?? 0;
}

test("front desk finds and confirms a booking once, even when two pages click at the same time (RF#4)", async ({ page, request }) => {
  const rt = await createTestRoomType({ rooms: 1 });
  const b = await createPendingBooking(request, rt.ratePlanId);
  const staff = await loginAsStaff(page, "front_desk");

  await page.getByRole("navigation", { name: "Admin" }).getByRole("link", { name: "Bookings" }).click();
  await expect(page).toHaveURL(/\/admin\/bookings$/);
  await page.getByLabel("Search").fill(b.reference);
  await page.getByRole("button", { name: "Filter" }).click();
  const table = page.getByRole("table", { name: "Bookings" });
  const row = table.getByRole("row").filter({ hasText: b.reference });
  await expect(row).toContainText("Rema Nair");
  await expect(row).toContainText(`${rt.name} × 1`);
  await expect(row).toContainText("Waiting for payment");
  await row.getByRole("link", { name: b.reference }).click();
  await expect(page.getByRole("heading", { name: `Booking ${b.reference}` })).toBeVisible();
  await expect(page.getByRole("button", { name: "Cancel booking" })).toHaveCount(0); // front desk has no bookings.cancel

  const second = await page.context().newPage();
  await second.goto(`/admin/bookings/${b.reference}`);
  await page.getByLabel("How was it paid?").fill("Cash at the desk");
  await second.getByLabel("How was it paid?").fill("Cash at the desk");
  await page.getByRole("button", { name: "Confirm (paid at property)" }).click();
  await expect(notice(page, "Booking confirmed.")).toBeVisible();
  await second.getByRole("button", { name: "Confirm (paid at property)" }).click();
  await expect(problem(second, "This booking is already confirmed.")).toBeVisible();
  await expect(shown(page, "Confirmed")).toBeVisible();

  const audits = (await auditRows("booking.confirmed", staff.id)).filter((a) => a.entity_id === b.id);
  expect(audits).toHaveLength(1);
  expect(audits[0].metadata).toEqual({ reference: b.reference, from: "pending_payment", to: "confirmed" });
  expect((await latestEmailFor(b.guestEmail)).subject).toBe(`Booking ${b.reference} confirmed`);

  // the guest's admin page lists the booking
  await page.goto(`/admin/guests/${b.customerId}`);
  await expect(page.getByRole("link", { name: b.reference })).toBeVisible();
});

test("a manager cancels with a reason and the room is free again", async ({ page, request }) => {
  const rt = await createTestRoomType({ rooms: 1 });
  const b = await createPendingBooking(request, rt.ratePlanId);
  expect(await roomsLeft(page, rt.id, b.checkIn, b.checkOut)).toBe(0);
  const staff = await loginAsStaff(page, "manager");
  await page.goto(`/admin/bookings/${b.reference}`);

  await page.getByRole("button", { name: "Cancel booking" }).click();
  await expect(page.getByText("Give a reason (up to 500 characters).")).toBeVisible();
  await page.getByLabel("Reason for cancelling").fill("Guest called to cancel");
  await page.getByRole("button", { name: "Cancel booking" }).click();
  await expect(notice(page, "Booking cancelled.")).toBeVisible();
  await expect(shown(page, "Cancelled")).toBeVisible();
  await expect(page.getByText("Guest called to cancel")).toBeVisible();
  expect(await roomsLeft(page, rt.id, b.checkIn, b.checkOut)).toBe(1);
  expect(await auditRows("booking.cancelled", staff.id)).toEqual([
    { entity_id: b.id, metadata: { reference: b.reference, from: "pending_payment", to: "cancelled" } },
  ]);
  expect((await latestEmailFor(b.guestEmail)).subject).toBe(`Booking ${b.reference} cancelled`);
});

test("front desk assigns a room, checks in and checks out; the room becomes dirty", async ({ page, request }) => {
  const rt = await createTestRoomType({ rooms: 2 });
  const b = await createPendingBooking(request, rt.ratePlanId, 0, 1);
  const staff = await loginAsStaff(page, "front_desk");
  await page.goto(`/admin/bookings/${b.reference}`);
  await page.getByLabel("How was it paid?").fill("Cash at the desk");
  await page.getByRole("button", { name: "Confirm (paid at property)" }).click();
  await expect(notice(page, "Booking confirmed.")).toBeVisible();

  await page.getByRole("button", { name: "Check in" }).click();
  await expect(problem(page, "Assign rooms before check-in.")).toBeVisible();

  const assign = page.getByRole("form", { name: "Assign rooms" });
  await assign.getByLabel(`Room ${rt.roomNumbers[0]}`).check();
  await assign.getByLabel(`Room ${rt.roomNumbers[1]}`).check();
  await assign.getByRole("button", { name: "Assign rooms" }).click();
  await expect(problem(page, "Choose exactly 1 room.")).toBeVisible();
  await assign.getByLabel(`Room ${rt.roomNumbers[1]}`).uncheck();
  await assign.getByRole("button", { name: "Assign rooms" }).click();
  await expect(notice(page, "Rooms assigned.")).toBeVisible();
  await expect(page.getByText(`Assigned: ${rt.roomNumbers[0]}`)).toBeVisible();

  await page.getByRole("button", { name: "Check in" }).click();
  await expect(notice(page, "Checked in.")).toBeVisible();
  await expect(shown(page, "Checked in")).toBeVisible();
  await page.getByRole("button", { name: "Check out" }).click();
  await expect(notice(page, "Checked out.")).toBeVisible();
  await expect(shown(page, "Checked out")).toBeVisible();

  const { data } = await serviceClient().from("rooms").select("room_number, status").eq("room_type_id", rt.id).order("room_number");
  expect(data).toEqual([
    { room_number: rt.roomNumbers[0], status: "dirty" },
    { room_number: rt.roomNumbers[1], status: "clean" },
  ]);
  await page.goto("/admin/rooms");
  await expect(page.getByLabel(`Status for room ${rt.roomNumbers[0]}`)).toHaveValue("dirty");
  for (const action of ["booking.rooms_assigned", "booking.checked_in", "booking.checked_out"]) {
    expect((await auditRows(action, staff.id)).filter((a) => a.entity_id === b.id)).toHaveLength(1);
  }
});

test("bookings list filters by status and arrival date; editors are kept out", async ({ page, request, browser }) => {
  const rt = await createTestRoomType({ rooms: 2 });
  const soon = await createPendingBooking(request, rt.ratePlanId, 3, 1);
  const later = await createPendingBooking(request, rt.ratePlanId, 9, 1);
  await loginAsStaff(page, "manager");
  await page.goto(`/admin/bookings?from=${resortDate(2)}&to=${resortDate(4)}&status=pending_payment`);
  const table = page.getByRole("table", { name: "Bookings" });
  await expect(table.getByRole("link", { name: soon.reference })).toBeVisible();
  await expect(table.getByRole("link", { name: later.reference })).toHaveCount(0);
  await page.goto(`/admin/bookings?status=confirmed&q=${soon.reference}`);
  await expect(page.getByText("No bookings match.")).toBeVisible();

  const ctx = await browser.newContext();
  const editorPage = await ctx.newPage();
  await loginAsStaff(editorPage, "editor");
  await expect(editorPage.getByRole("navigation", { name: "Admin" }).getByText("Bookings")).toHaveCount(0);
  await editorPage.goto("/admin/bookings");
  await expect(editorPage).toHaveURL(/\/admin\/dashboard\?error=forbidden$/);
  await editorPage.goto(`/admin/bookings/${soon.reference}`);
  await expect(editorPage).toHaveURL(/\/admin\/dashboard\?error=forbidden$/);
  await ctx.close();
});
