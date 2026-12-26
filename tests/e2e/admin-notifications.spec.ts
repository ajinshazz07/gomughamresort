import { expect, test } from "@playwright/test";
import { createPendingBooking, fakePaymentId, orderViaApi, paymentEvent, webhookViaApi } from "./helpers/payments";
import { loginAsStaff } from "./helpers/staff";
import { serviceClient } from "./helpers/supabase-admin";

test("the admin bell shows a guest's paid booking, and pops up a new enquiry without a reload", async ({ page, request }) => {
  const { booking, me } = await createPendingBooking(request);
  const { orderId, amountMinor } = await (await orderViaApi(request, me.accessToken, booking.id)).json();
  await webhookViaApi(request, paymentEvent("payment.captured", { orderId, paymentId: fakePaymentId(orderId), amountMinor }));

  await loginAsStaff(page, "front_desk");
  const bell = page.locator("summary[aria-label^='Alerts']");
  await expect(bell).toHaveAttribute("aria-label", /new/);
  await bell.click();
  const activity = page.getByRole("list", { name: "Recent activity" });
  await expect(activity.getByRole("link", { name: new RegExp(`Booking ${booking.reference} confirmed`) })).toBeVisible();
  await expect(bell).not.toHaveAttribute("aria-label", /new/); // opening it marks them seen
  await activity.getByRole("link", { name: new RegExp(booking.reference) }).click();
  await expect(page).toHaveURL(new RegExp(`/admin/bookings/${booking.reference}$`));
  await page.reload();
  await expect(bell).not.toHaveAttribute("aria-label", /new/); // and they stay seen

  const { error } = await serviceClient().from("enquiries").insert({ name: "Bell Test", phone: "9847000000", message: "Is breakfast served?" });
  expect(error).toBeNull();
  await expect(page.getByRole("status").filter({ hasText: "New enquiry" })).toBeVisible({ timeout: 30_000 });
});
