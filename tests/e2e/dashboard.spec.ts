import { expect, test } from "@playwright/test";
import { loginAsStaff } from "./helpers/staff";

test("the admin dashboard shows the stat cards, charts, recent bookings and quick links", async ({ page }) => {
  await loginAsStaff(page, "admin");
  await page.goto("/admin/dashboard");
  await expect(page.getByText("Welcome back")).toBeVisible();
  for (const label of ["Total bookings", "Total rooms", "Total guests", "Total revenue"]) await expect(page.getByText(label, { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Booking overview" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Recent bookings" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Room occupancy tonight" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Quick links" })).toBeVisible();
  await page.getByRole("link", { name: "Last 7 days" }).click();
  await expect(page).toHaveURL(/range=7/);
});

test("the top search takes staff to the matching bookings", async ({ page }) => {
  await loginAsStaff(page, "admin");
  await page.goto("/admin/dashboard");
  await page.getByRole("searchbox", { name: "Find a booking" }).fill("KR-");
  await page.getByRole("searchbox", { name: "Find a booking" }).press("Enter");
  await expect(page).toHaveURL(/\/admin\/bookings\?q=KR-/);
});

test("an editor sees only what the role allows: no booking figures, but their quick links", async ({ page }) => {
  await loginAsStaff(page, "editor");
  await page.goto("/admin/dashboard");
  await expect(page.getByText("Welcome back")).toBeVisible();
  await expect(page.getByText("Total bookings")).toHaveCount(0);
  await expect(page.getByText("Total revenue")).toHaveCount(0);
  await expect(page.getByRole("searchbox", { name: "Find a booking" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Quick links" })).toBeVisible();
  await expect(page.getByRole("main").getByRole("link", { name: "Site images" })).toBeVisible();
});

test("on a phone the menu button opens the sidebar with every section", async ({ page }) => {
  await loginAsStaff(page, "admin");
  await page.setViewportSize({ width: 390, height: 700 });
  await page.goto("/admin/dashboard");
  await page.getByRole("button", { name: "Open menu" }).click();
  const nav = page.getByRole("navigation", { name: "Admin" });
  await expect(nav.getByRole("link", { name: "Settings" })).toBeVisible();
  await nav.getByRole("link", { name: "Rooms" }).click();
  await expect(page).toHaveURL(/\/admin\/rooms/);
});
