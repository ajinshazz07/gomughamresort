import { expect, test } from "@playwright/test";
import { loginAsStaff } from "./helpers/staff";

const sidebar = (page: import("@playwright/test").Page) => page.getByRole("navigation", { name: "Admin" });

test("front desk is turned away from the media library", async ({ page }) => {
  await loginAsStaff(page, "front_desk");
  await expect(sidebar(page).getByRole("link", { name: "CMS" })).toHaveCount(0);
  await page.goto("/admin/cms/media");
  await expect(page).toHaveURL(/\/admin\/dashboard\?error=forbidden$/);
  await expect(page.getByText("You don't have access to that section.")).toBeVisible();
});

test("an editor's sidebar links to the CMS", async ({ page }) => {
  await loginAsStaff(page, "editor");
  await expect(sidebar(page).getByRole("link", { name: "CMS" })).toHaveAttribute("href", "/admin/cms");
  await expect(sidebar(page).getByRole("link", { name: "Settings" })).toHaveCount(0);
});

test("a manager's sidebar links to settings", async ({ page }) => {
  await loginAsStaff(page, "manager");
  await expect(sidebar(page).getByRole("link", { name: "Settings" })).toHaveAttribute("href", "/admin/settings");
});
