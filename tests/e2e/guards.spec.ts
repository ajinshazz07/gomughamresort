import { expect, test } from "@playwright/test";

test("signed-out visitor to /my-bookings goes to customer login", async ({ page }) => {
  await page.goto("/my-bookings");
  await expect(page).toHaveURL(/\/login\?next=%2Fmy-bookings$/);
});

test("signed-out visitor to /admin/dashboard goes to admin login", async ({ page }) => {
  await page.goto("/admin/dashboard");
  await expect(page).toHaveURL(/\/admin\/login$/);
});

test("home page is public", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: "Guest login" })).toBeVisible();
});
