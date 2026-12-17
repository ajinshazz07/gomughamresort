import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { createTestConnection, mapRoom, otaBooking, otaEvent, sendOtaWebhook, type TestConnection } from "./helpers/ota";
import { createTestRoomType, shortId } from "./helpers/rooms";
import { loginAsStaff } from "./helpers/staff";
import { serviceClient } from "./helpers/supabase-admin";

async function importBooking(request: APIRequestContext, conn: TestConnection, over: Parameters<typeof otaEvent>[0] = {}) {
  const event = otaEvent({ externalReservationId: `BC-${shortId()}`, ...over });
  expect((await sendOtaWebhook(request, conn, [event])).status()).toBe(200);
  const booking = await otaBooking(conn, event.externalReservationId);
  if (!booking) throw new Error("the OTA booking was not imported");
  return { event, booking };
}

async function setup() {
  const rt = await createTestRoomType({ rooms: 1, rateFrom: 0, rateDays: 60 });
  const conn = await createTestConnection();
  await mapRoom(conn, rt.id, rt.ratePlanId, "R1", "P1");
  return { rt, conn };
}

const overbookedCount = async (page: Page) => {
  await page.goto("/admin/dashboard");
  const text = await page.getByRole("link", { name: /Overbooked upcoming stays/ }).innerText();
  return Number(/(\d+)/.exec(text)![1]);
};

test.describe("OTA bookings in the admin", () => {
  test("the list shows the OTA source and the detail shows the reservation and who is paid", async ({ page, request }) => {
    await loginAsStaff(page, "manager");
    const { conn } = await setup();
    const { event, booking } = await importBooking(request, conn, { externalReservationId: "BC-123-X", paymentModel: "ota_collect" });

    await page.goto(`/admin/bookings?q=${booking.reference}`);
    await expect(page.getByRole("row").filter({ hasText: booking.reference })).toContainText("Booking.com");

    await page.goto(`/admin/bookings/${booking.reference}`);
    await expect(page.getByText(`OTA reservation ${event.externalReservationId} · Paid to Booking.com`)).toBeVisible();
    await expect(page.getByText("Overbooked", { exact: true })).toHaveCount(0);
  });

  test("a pay-at-property reservation says so", async ({ page, request }) => {
    await loginAsStaff(page, "manager");
    const { conn } = await setup();
    const { event, booking } = await importBooking(request, conn, { paymentModel: "pay_at_property", channel: "agoda" });
    await page.goto(`/admin/bookings/${booking.reference}`);
    await expect(page.getByText(`OTA reservation ${event.externalReservationId} · Pay at property`)).toBeVisible();
  });

  test("an overbooked import shows the badge and raises the dashboard count", async ({ page, request }) => {
    await loginAsStaff(page, "manager");
    const { conn } = await setup();
    const before = await overbookedCount(page);
    await importBooking(request, conn);
    const second = await importBooking(request, conn);
    expect(second.booking.overbooked).toBe(true);

    await page.goto(`/admin/bookings/${second.booking.reference}`);
    await expect(page.getByText("Overbooked", { exact: true })).toBeVisible();
    await page.goto(`/admin/bookings?q=${second.booking.reference}`);
    await expect(page.getByRole("row").filter({ hasText: second.booking.reference })).toContainText("Overbooked");

    expect(await overbookedCount(page)).toBe(before + 1);
    await page.getByRole("link", { name: /Overbooked upcoming stays/ }).click();
    await expect(page).toHaveURL(/\/admin\/ota\?view=attention$/);
    await expect(page.getByRole("link", { name: second.booking.reference })).toBeVisible();
  });

  test("an OTA booking has no Razorpay actions", async ({ page, request }) => {
    await loginAsStaff(page, "admin");
    const { conn } = await setup();
    const { booking } = await importBooking(request, conn);
    await page.goto(`/admin/bookings/${booking.reference}`);
    await expect(page.getByText("OTA reservation")).toBeVisible();
    await expect(page.getByRole("button", { name: "Check with Razorpay" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Refund" })).toHaveCount(0);
    await expect(page.getByRole("region", { name: "Payments" })).toHaveCount(0);
  });

  test("staff cannot cancel an OTA booking", async ({ page, request }) => {
    await loginAsStaff(page, "manager");
    const { conn } = await setup();
    const { booking } = await importBooking(request, conn);
    await page.goto(`/admin/bookings/${booking.reference}`);
    await page.getByLabel("Reason for cancelling").fill("Guest phoned");
    await page.getByRole("button", { name: "Cancel booking" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Cancel this on Booking.com: OTA bookings are changed by the channel manager." })).toBeVisible();
    const { data } = await serviceClient().from("bookings").select("status").eq("id", booking.id).single();
    expect(data?.status).toBe("confirmed");
  });
});
