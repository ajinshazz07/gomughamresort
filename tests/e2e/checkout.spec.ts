import { expect, test } from "@playwright/test";
import { createTestRoomType, resortDate } from "./helpers/rooms";
import { refreshPublicCms } from "./helpers/cms";
import { serviceClient } from "./helpers/supabase-admin";
import { createTestUser } from "./helpers/users";

for (const [device, viewport] of [["desktop", { width: 1280, height: 800 }], ["phone", { width: 390, height: 844 }]] as const) {
  test(`${device}: room page to confirmed booking through checkout`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const rt = await createTestRoomType({ rooms: 1, priceMinor: 650000 });
    const me = await createTestUser({ role: "customer" });
    const noSidewaysScroll = async () =>
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
    try {
      await refreshPublicCms(); // the room list is cached; the admin screens refresh it, a direct insert does not
      await page.goto(`/rooms/${rt.slug}`);
      await page.locator("a:visible", { hasText: "Check dates" }).first().click();
      await expect(page).toHaveURL(new RegExp(`/book/room/${rt.slug}$`));
      await page.getByLabel("Check-in").fill(resortDate(5));
      await page.getByLabel("Check-out").fill(resortDate(7));
      await page.getByRole("button", { name: "Search" }).click();
      await expect(page.getByRole("button", { name: "Continue to guest details" })).toBeVisible();
      await noSidewaysScroll();
      await page.getByRole("button", { name: "Continue to guest details" }).click();

      // log in, and come back to the same room and dates
      await expect(page).toHaveURL(/\/login\?next=/);
      await page.getByLabel("Email").fill(me.email);
      await page.getByLabel("Password").fill(me.password);
      await page.getByRole("button", { name: "Log in" }).click();
      await expect(page).toHaveURL(new RegExp(`/book/room/${rt.slug}\\?checkIn=${resortDate(5)}`));
      await page.getByRole("button", { name: "Continue to guest details" }).click();

      await expect(page).toHaveURL(/\/book\/KR-[A-Z2-9]{6}$/);
      const reference = page.url().split("/").at(-1)!;
      await expect(page.getByRole("list", { name: "Booking steps" }).locator('[aria-current="step"]')).toContainText("Guest details");
      await expect(page.getByRole("button", { name: /enquir/i })).toHaveCount(0);
      // "Select room" is done: it leads back to the dates, keeping them
      const steps = page.getByRole("list", { name: "Booking steps" });
      await expect(steps.getByRole("link")).toHaveCount(1);
      await steps.getByRole("link", { name: /Select room/ }).click();
      await expect(page).toHaveURL(new RegExp(`/book/room/${rt.slug}\\?checkIn=${resortDate(5)}`));
      await page.goBack();
      await expect(page).toHaveURL(new RegExp(`/book/${reference}$`));
      if (device === "phone") await page.getByRole("button", { name: /booking summary/ }).click();
      await expect(page.getByRole("complementary", { name: "Your booking" })).toContainText("₹13,650");
      await noSidewaysScroll();

      // required fields carry a red *, the optional ones don't
      const form = page.locator("#guest-details");
      for (const label of ["Full name", "Email", "Mobile number"]) {
        await expect(form.locator("label", { hasText: label })).toHaveText(`${label}*`);
      }
      await expect(form.locator("label", { hasText: "Dietary requirements" })).toHaveText("Dietary requirements");

      const confirm = page.getByRole("button", { name: "Confirm & Pay" });
      const missing = page.getByText("Please fill in the fields marked * to continue.");
      await expect(missing).toHaveCount(0);
      await confirm.click();
      await expect(page.getByText("Enter a valid phone number.")).toBeVisible();
      await expect(missing).toBeVisible();

      await page.getByRole("textbox", { name: "Mobile number" }).fill("98470 33333");
      await expect(missing).toHaveCount(0);
      await page.getByLabel("Special occasion").selectOption("Anniversary");
      await page.reload(); // what was typed is kept
      await expect(page.getByRole("textbox", { name: "Mobile number" })).toHaveValue("98470 33333");
      await confirm.click();

      const dialog = page.getByRole("dialog", { name: "Test payment (no money moves)" });
      await expect(dialog).toBeVisible();
      await expect(page).toHaveURL(new RegExp(`/my-bookings/${reference}$`));
      await dialog.getByRole("button", { name: "Pay", exact: true }).click();
      await expect(page.getByText("Confirmed. Paid ₹13,650.")).toBeVisible();
      await expect(page.getByRole("list", { name: "Booking steps" }).locator('[aria-current="step"]')).toHaveText("Confirmation (done)"); // ticked, not a waiting "4"
      await expect(page.getByRole("list", { name: "Booking steps" }).getByRole("link")).toHaveCount(0);

      const { data } = await serviceClient().from("bookings").select("guest_phone, special_requests").eq("reference", reference).single();
      expect(data).toEqual({ guest_phone: "+91 98470 33333", special_requests: "Occasion: Anniversary" });
    } finally {
      await serviceClient().from("room_types").update({ active: false }).eq("id", rt.id);
    }
  });
}
