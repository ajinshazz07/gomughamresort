import { expect, test, type Page } from "@playwright/test";
import { createTestUser } from "./helpers/users";

async function adminLogin(page: Page, email: string, password: string) {
  await page.goto("/admin/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
}

const sidebar = (page: Page) => page.getByRole("navigation", { name: "Admin" });

test("admin logs in and sees the dashboard with every section", async ({ page }) => {
  const user = await createTestUser({ role: "admin" });
  await adminLogin(page, user.email, user.password);
  await expect(page).toHaveURL(/\/admin\/dashboard$/);
  const header = page.getByRole("banner");
  await expect(header.getByText(user.fullName)).toBeVisible();
  await expect(header.getByText("admin", { exact: true })).toBeVisible();
  for (const section of ["Dashboard", "CMS", "Rooms", "Rates", "Inventory", "Bookings", "Guests", "Payments", "OTA", "Reports", "Settings"]) {
    await expect(sidebar(page).getByText(section, { exact: true })).toBeVisible();
  }
});

test("editor sees only content sections", async ({ page }) => {
  const user = await createTestUser({ role: "editor" });
  await adminLogin(page, user.email, user.password);
  await expect(page).toHaveURL(/\/admin\/dashboard$/);
  for (const section of ["Dashboard", "CMS", "Rooms"]) {
    await expect(sidebar(page).getByText(section, { exact: true })).toBeVisible();
  }
  for (const section of ["Rates", "Bookings", "Payments", "Settings"]) {
    await expect(sidebar(page).getByText(section, { exact: true })).toHaveCount(0);
  }
});

test("front desk sees bookings and guests but not CMS or reports", async ({ page }) => {
  const user = await createTestUser({ role: "front_desk" });
  await adminLogin(page, user.email, user.password);
  await expect(sidebar(page).getByText("Bookings", { exact: true })).toBeVisible();
  await expect(sidebar(page).getByText("Guests", { exact: true })).toBeVisible();
  await expect(sidebar(page).getByText("CMS", { exact: true })).toHaveCount(0);
  await expect(sidebar(page).getByText("Reports", { exact: true })).toHaveCount(0);
});

test("customer credentials are refused at the admin login and signed out", async ({ page }) => {
  const user = await createTestUser({ role: "customer" });
  await adminLogin(page, user.email, user.password);
  await expect(page.getByText("This account does not have admin access.")).toBeVisible();
  await page.goto("/my-bookings");
  await expect(page).toHaveURL(/\/login\?next=/);
});

test("deactivated staff are refused at the admin login", async ({ page }) => {
  const user = await createTestUser({ role: "manager", active: false });
  await adminLogin(page, user.email, user.password);
  await expect(page.getByText("This account does not have admin access.")).toBeVisible();
});

test("a signed-in customer going straight to the admin panel is turned away", async ({ page }) => {
  const user = await createTestUser({ role: "customer" });
  await page.goto("/login");
  await page.getByLabel("Email").fill(user.email);
  await page.getByLabel("Password").fill(user.password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/my-bookings$/);

  await page.goto("/admin/dashboard");
  await expect(page).toHaveURL(/\/admin\/login\?error=forbidden$/);
  await expect(page.getByText("This account does not have admin access.")).toBeVisible();
});

test("a signed-in admin opening or reloading the admin login goes to the dashboard", async ({ page }) => {
  const user = await createTestUser({ role: "admin" });
  await adminLogin(page, user.email, user.password);
  await expect(page).toHaveURL(/\/admin\/dashboard$/);
  await page.goto("/admin/login");
  await expect(page).toHaveURL(/\/admin\/dashboard$/);
  await page.reload();
  await expect(page).toHaveURL(/\/admin\/dashboard$/);
  await expect(page.getByRole("banner").getByText(user.fullName)).toBeVisible();
});

test("admin signs out and loses access", async ({ page }) => {
  const user = await createTestUser({ role: "admin" });
  await adminLogin(page, user.email, user.password);
  await expect(page).toHaveURL(/\/admin\/dashboard$/);
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/admin\/login$/);
  await page.goto("/admin/dashboard");
  await expect(page).toHaveURL(/\/admin\/login$/);
});

test("admin login page does not leak the service role key", async ({ page }) => {
  const response = await page.goto("/admin/login");
  const html = (await response!.text()) + (await page.content());
  expect(html).not.toContain("service_role");
  const secretKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  if (secretKey) expect(html).not.toContain(secretKey);
});
