import { expect, test, type Page } from "@playwright/test";
import { createPendingBooking, expireHoldNow } from "./helpers/payments";
import { createTestRoomType, resortDate } from "./helpers/rooms";
import { serviceClient } from "./helpers/supabase-admin";
import { createTestUser } from "./helpers/users";

async function logIn(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/my-bookings$/);
}

async function paymentRows(bookingId: string) {
  const { data, error } = await serviceClient().from("payments").select("id, status").eq("booking_id", bookingId);
  if (error) throw error;
  return data;
}

const testPayment = (page: Page) => page.getByRole("dialog", { name: "Test payment (no money moves)" });

test("a guest books, pays with the test payment and sees the booking confirmed", async ({ page }) => {
  const rt = await createTestRoomType({ rooms: 1, priceMinor: 650000 });
  const me = await createTestUser({ role: "customer" });
  await logIn(page, me.email, me.password);

  await page.goto(`/book?checkIn=${resortDate(5)}&checkOut=${resortDate(7)}&adults=2`);
  await page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: rt.name }) }).getByRole("button", { name: "Book" }).click();
  await expect(page).toHaveURL(/\/book\/KR-[A-Z2-9]{6}$/);
  const reference = page.url().split("/").at(-1)!;
  await page.getByRole("textbox", { name: "Phone" }).fill("+91 98470 33333");
  await page.getByRole("button", { name: "Continue to payment" }).click();

  // the pay screen: total, countdown, pay button
  await expect(page).toHaveURL(new RegExp(`/my-bookings/${reference}$`));
  await expect(page.getByText(/Waiting for payment until \d{2}:\d{2}/)).toBeVisible();
  await expect(page.getByRole("timer")).toHaveText(/[0-3]\d:\d{2}/);
  await expect(page.getByText("₹13,650").first()).toBeVisible();
  await page.getByRole("button", { name: "Pay ₹13,650 now" }).click();

  await testPayment(page).getByRole("button", { name: "Pay", exact: true }).click();
  await expect(page.getByText("Confirmed. Paid ₹13,650.")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Pay / })).toHaveCount(0);
  await expect(page.getByRole("timer")).toHaveCount(0);

  await page.goto("/my-bookings");
  await expect(page.getByRole("listitem").filter({ hasText: reference })).toContainText("Confirmed");
});

test("RF#5: a failed payment can be tried again with the same order", async ({ page, request }) => {
  const { me, booking } = await createPendingBooking(request);
  await logIn(page, me.email, me.password);
  await page.goto(`/my-bookings/${booking.reference}`);

  await page.getByRole("button", { name: "Pay ₹13,650 now" }).click();
  await testPayment(page).getByRole("button", { name: "Fail" }).click();
  await expect(page.getByText("The payment failed: The payment didn't go through. You can try again.")).toBeVisible();
  await expect(page.getByText("Waiting for payment", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Pay ₹13,650 now" }).click();
  await testPayment(page).getByRole("button", { name: "Pay", exact: true }).click();
  await expect(page.getByText("Confirmed. Paid ₹13,650.")).toBeVisible();
  await expect(page.getByText("The payment failed")).toHaveCount(0);

  const rows = await paymentRows(booking.id);
  expect(rows).toHaveLength(1);
  expect(rows[0].status).toBe("paid");
});

test("closing the test payment changes nothing and says so", async ({ page, request }) => {
  const { me, booking } = await createPendingBooking(request);
  await logIn(page, me.email, me.password);
  await page.goto(`/my-bookings/${booking.reference}`);
  await page.getByRole("button", { name: "Pay ₹13,650 now" }).click();
  await testPayment(page).getByRole("button", { name: "Close" }).click();
  await expect(page.getByText("Payment not completed. You can try again.")).toBeVisible();
  await expect(testPayment(page)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Pay ₹13,650 now" })).toBeEnabled();
});

test("after the payment window ends there is nothing to pay", async ({ page, request }) => {
  const { me, booking } = await createPendingBooking(request);
  await expireHoldNow(booking.id);
  await logIn(page, me.email, me.password);
  await page.goto(`/my-bookings/${booking.reference}`);
  await expect(page.getByText("This booking has expired")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Pay / })).toHaveCount(0);
  await expect(page.getByRole("timer")).toHaveCount(0);
});

test("another guest gets the 404 page for my pay screen", async ({ page, request }) => {
  const { booking } = await createPendingBooking(request);
  const other = await createTestUser({ role: "customer" });
  await logIn(page, other.email, other.password);
  const res = await page.goto(`/my-bookings/${booking.reference}`);
  expect(res?.status()).toBe(404);
  await expect(page.getByText(booking.reference)).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Pay / })).toHaveCount(0);
});

/** Makes the next server action requests from this page fail at the network (the action promise rejects). */
async function failServerActions(page: Page, count: number) {
  let left = count;
  await page.route("**/my-bookings/**", async (route) => {
    const r = route.request();
    if (left > 0 && r.method() === "POST" && r.headers()["next-action"]) {
      left -= 1;
      await route.abort("connectionfailed");
    } else {
      await route.continue();
    }
  });
}

test("when the payment service can't be reached the page says so and keeps working", async ({ page, request }) => {
  const { me, booking } = await createPendingBooking(request);
  await logIn(page, me.email, me.password);
  await page.goto(`/my-bookings/${booking.reference}`);
  const down = page.getByText("We couldn't reach the payment service. Please try again.");

  // starting the payment fails
  await failServerActions(page, 1);
  await page.getByRole("button", { name: "Pay ₹13,650 now" }).click();
  await expect(down).toBeVisible();
  await expect(page.getByRole("heading", { name: `Booking ${booking.reference}` })).toBeVisible();

  // the test payment's Pay fails
  await page.getByRole("button", { name: "Pay ₹13,650 now" }).click();
  await expect(testPayment(page)).toBeVisible();
  await failServerActions(page, 1);
  await testPayment(page).getByRole("button", { name: "Pay", exact: true }).click();
  await expect(down).toBeVisible();
  await expect(page.getByRole("heading", { name: `Booking ${booking.reference}` })).toBeVisible();

  // and trying again works
  await page.unrouteAll();
  await page.getByRole("button", { name: "Pay ₹13,650 now" }).click();
  await testPayment(page).getByRole("button", { name: "Pay", exact: true }).click();
  await expect(page.getByText("Confirmed. Paid ₹13,650.")).toBeVisible();
});
