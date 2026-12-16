import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { emailSubjectsFor, latestEmailFor } from "./helpers/mailpit";
import { createPendingBooking, expireHoldNow, fakePaymentId, orderViaApi, paymentEvent, webhookViaApi } from "./helpers/payments";
import { auditRows } from "./helpers/rooms";
import { loginAsStaff } from "./helpers/staff";
import { serviceClient } from "./helpers/supabase-admin";

const notice = (page: Page, text: string) => page.getByRole("status").filter({ hasText: text });
const problem = (page: Page, text: string) => page.getByRole("alert").filter({ hasText: text });
const panel = (page: Page) => page.getByRole("region", { name: "Payments" });

/** A booking paid online through the webhook (2 nights at ₹6,500: ₹13,650). */
async function paidBooking(request: APIRequestContext) {
  const pending = await createPendingBooking(request);
  const { orderId, amountMinor } = await (await orderViaApi(request, pending.me.accessToken, pending.booking.id)).json();
  const res = await webhookViaApi(request, paymentEvent("payment.captured", { orderId, paymentId: fakePaymentId(orderId), amountMinor }));
  expect(await res.json()).toEqual({ outcome: "confirmed" });
  return { ...pending, orderId };
}

test("front desk sees payments but can't refund; an editor is kept out; a manager refunds part of a payment", async ({ page, browser, request }) => {
  const { booking, guestEmail } = await paidBooking(request);

  await loginAsStaff(page, "front_desk");
  await page.getByRole("navigation", { name: "Admin" }).getByRole("link", { name: "Payments" }).click();
  await expect(page).toHaveURL(/\/admin\/payments$/);
  await expect(page.getByRole("table", { name: "Payments" }).getByRole("row").filter({ hasText: booking.reference })).toContainText("₹13,650");
  await page.goto(`/admin/bookings/${booking.reference}`);
  await expect(panel(page)).toContainText("Paid");
  await expect(panel(page)).toContainText("₹13,650");
  await expect(panel(page).getByRole("button", { name: "Refund" })).toHaveCount(0);

  const editorPage = await (await browser.newContext()).newPage();
  await loginAsStaff(editorPage, "editor");
  await editorPage.goto("/admin/payments");
  await expect(editorPage).toHaveURL(/\/admin\/dashboard\?error=forbidden$/);

  const managerPage = await (await browser.newContext()).newPage();
  const manager = await loginAsStaff(managerPage, "manager");
  await managerPage.goto(`/admin/bookings/${booking.reference}`);
  await panel(managerPage).getByLabel("Amount to refund (₹)").fill("5000");
  await panel(managerPage).getByLabel("Reason for refund").fill("Guest left a day early");
  await panel(managerPage).getByRole("button", { name: "Refund" }).click();
  await expect(notice(managerPage, "Refund processed.")).toBeVisible();
  await expect(panel(managerPage)).toContainText("₹5,000 Processed");
  await expect(panel(managerPage)).toContainText("Guest left a day early");

  const mail = await latestEmailFor(guestEmail);
  expect(mail.subject).toBe(`Booking ${booking.reference} refunded`);
  expect(mail.text).toContain(`We've refunded ₹5,000 for booking ${booking.reference}.`);
  const audit = await auditRows("payment.refund_requested", manager.id);
  expect(audit).toHaveLength(1);
  expect(audit[0].metadata).toEqual({ reference: booking.reference, amount_minor: 500000 });
});

test("a refund amount must be a number of rupees with at most 2 decimals", async ({ page, request }) => {
  const { booking } = await paidBooking(request);
  await loginAsStaff(page, "manager");
  await page.goto(`/admin/bookings/${booking.reference}`);
  await panel(page).getByLabel("Amount to refund (₹)").fill("10.005");
  await panel(page).getByLabel("Reason for refund").fill("Typo check");
  await panel(page).getByRole("button", { name: "Refund" }).click();
  await expect(problem(page, "Enter an amount in rupees, with at most 2 decimals.")).toBeVisible();
  const { data: payment } = await serviceClient().from("payments").select("id").eq("booking_id", booking.id).single();
  const { count } = await serviceClient().from("refunds").select("id", { count: "exact", head: true }).eq("payment_id", payment!.id);
  expect(count).toBe(0);
});

test("RF#4: two ₹10,000 refunds of a ₹13,650 payment at the same moment: only one goes through", async ({ page, request }) => {
  const { booking, orderId } = await paidBooking(request);
  await loginAsStaff(page, "manager");
  const second = await page.context().newPage();
  for (const p of [page, second]) {
    await p.goto(`/admin/bookings/${booking.reference}`);
    await panel(p).getByLabel("Amount to refund (₹)").fill("10000");
    await panel(p).getByLabel("Reason for refund").fill("Double click test");
  }
  await Promise.all([page, second].map((p) => panel(p).getByRole("button", { name: "Refund" }).click()));

  const texts = await Promise.all(
    [page, second].map(async (p) => {
      await expect(p.getByRole("status").or(p.getByRole("alert")).filter({ hasText: /Refund processed\.|more than is left/ })).toBeVisible();
      return (await p.getByRole("status").or(p.getByRole("alert")).allInnerTexts()).join(" ");
    }),
  );
  expect(texts.filter((t) => t.includes("Refund processed.")).length).toBe(1);
  expect(texts.filter((t) => t.includes("That's more than is left to refund.")).length).toBe(1);
  const { data: payment } = await serviceClient().from("payments").select("id").eq("provider_order_id", orderId).single();
  const { data } = await serviceClient().from("refunds").select("amount_minor").eq("payment_id", payment!.id);
  expect(data).toEqual([{ amount_minor: 1000000 }]);
});

test("RF#2: a payment after the booking expired needs attention until it is refunded and handled", async ({ page, request }) => {
  const pending = await createPendingBooking(request);
  const { orderId, amountMinor } = await (await orderViaApi(request, pending.me.accessToken, pending.booking.id)).json();
  await expireHoldNow(pending.booking.id);
  const res = await webhookViaApi(request, paymentEvent("payment.captured", { orderId, paymentId: fakePaymentId(orderId), amountMinor }));
  expect(await res.json()).toEqual({ outcome: "late" });

  await loginAsStaff(page, "manager");
  await page.goto("/admin/payments?view=attention");
  await expect(page.getByRole("link", { name: /^Needs attention \(\d+\)$/ })).toBeVisible();
  const row = page.getByRole("table", { name: "Payments" }).getByRole("row").filter({ hasText: pending.booking.reference });
  await expect(row).toContainText("Paid after the booking expired: refund it");

  await row.getByRole("link", { name: "Refund" }).click();
  await expect(page).toHaveURL(new RegExp(`/admin/bookings/${pending.booking.reference}`));
  await panel(page).getByLabel("Amount to refund (₹)").fill("13650");
  await panel(page).getByLabel("Reason for refund").fill("Paid after the booking expired");
  await panel(page).getByRole("button", { name: "Refund" }).click();
  await expect(notice(page, "Refund processed.")).toBeVisible();

  await page.goto("/admin/payments?view=attention");
  await page.getByRole("table", { name: "Payments" }).getByRole("row").filter({ hasText: pending.booking.reference })
    .getByRole("button", { name: "Mark as handled" }).click();
  await expect(notice(page, "Marked as handled.")).toBeVisible();
  await expect(page.getByRole("table", { name: "Payments" }).getByRole("row").filter({ hasText: pending.booking.reference })).toHaveCount(0);
  const { data } = await serviceClient().from("payments").select("reviewed_at").eq("provider_order_id", orderId).single();
  expect(data!.reviewed_at).not.toBeNull();
});

test("confirming by hand needs a note saying how it was paid", async ({ page, request }) => {
  const { booking } = await createPendingBooking(request);
  const staff = await loginAsStaff(page, "front_desk");
  await page.goto(`/admin/bookings/${booking.reference}`);
  const howPaid = page.getByLabel("How was it paid?");
  await expect(howPaid).toHaveAttribute("required", "");

  await page.getByRole("button", { name: "Confirm (paid at property)" }).click();
  await expect(problem(page, "Say how this booking was paid.")).toBeVisible();
  expect((await serviceClient().from("bookings").select("status").eq("id", booking.id).single()).data!.status).toBe("pending_payment");

  await howPaid.fill("Bank transfer");
  await page.getByRole("button", { name: "Confirm (paid at property)" }).click();
  await expect(notice(page, "Booking confirmed.")).toBeVisible();
  const { data } = await serviceClient().from("bookings").select("status, staff_note").eq("id", booking.id).single();
  expect(data).toEqual({ status: "confirmed", staff_note: "Bank transfer" });
  const audit = await auditRows("booking.confirmed", staff.id);
  expect(audit).toHaveLength(1);
  expect(audit[0].metadata).toMatchObject({ reference: booking.reference, to: "confirmed" });
});

test("Check with Razorpay finds a payment the webhook missed and confirms the booking", async ({ page, request }) => {
  const { me, booking } = await createPendingBooking(request);
  expect((await orderViaApi(request, me.accessToken, booking.id)).status()).toBe(200);
  const staff = await loginAsStaff(page, "front_desk");
  await page.goto(`/admin/bookings/${booking.reference}`);
  await panel(page).getByRole("button", { name: "Check with Razorpay" }).click();
  await expect(notice(page, "Payment found: the booking is confirmed.")).toBeVisible();
  await expect(page.getByText("Confirmed", { exact: true }).filter({ visible: true }).first()).toBeVisible();
  expect((await serviceClient().from("bookings").select("status").eq("id", booking.id).single()).data!.status).toBe("confirmed");
  expect(await auditRows("payment.checked", staff.id)).toHaveLength(1);
});

test("Check refunds with Razorpay records refunds whose webhook never came, once, and emails the guest once", async ({ page, request }) => {
  const { booking, guestEmail, orderId } = await paidBooking(request);
  const db = serviceClient();
  const { data: payment } = await db.from("payments").select("id").eq("provider_order_id", orderId).single();
  // Two refunds still waiting: one with Razorpay's id, one where Razorpay never answered (found by our id in its notes).
  const { error } = await db.from("refunds").insert([
    { payment_id: payment!.id, amount_minor: 200000, reason: "Guest asked", provider_refund_id: `rfnd_fake_${Date.now()}` },
    { payment_id: payment!.id, amount_minor: 10000, reason: "Goodwill", provider_refund_id: null },
  ]);
  expect(error).toBeNull();

  const staff = await loginAsStaff(page, "front_desk");
  await page.goto(`/admin/bookings/${booking.reference}`);
  await expect(panel(page)).toContainText("₹2,000 Pending");
  await expect(panel(page)).toContainText("₹100 Pending");
  await panel(page).getByRole("button", { name: "Check refunds with Razorpay" }).click();
  await expect(notice(page, "2 refunds processed.")).toBeVisible();
  await expect(panel(page)).toContainText("₹2,000 Processed");
  await expect(panel(page)).toContainText("₹100 Processed");
  await expect(panel(page).getByRole("button", { name: "Check refunds with Razorpay" })).toHaveCount(0);

  const { data: rows } = await db.from("refunds").select("status").eq("payment_id", payment!.id);
  expect(rows!.map((r) => r.status)).toEqual(["processed", "processed"]);
  await expect.poll(async () => (await emailSubjectsFor(guestEmail)).filter((s) => s === `Booking ${booking.reference} refunded`).length).toBe(2);
  const audit = await auditRows("payment.refunds_checked", staff.id);
  expect(audit).toHaveLength(1);
  expect(audit[0].metadata).toEqual({ reference: booking.reference, processed: 2, failed: 0, pending: 0 });
});
