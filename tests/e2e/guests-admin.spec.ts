import { expect, test } from "@playwright/test";
import { auditRows } from "./helpers/rooms";
import { loginAsStaff } from "./helpers/staff";
import { createTestUser } from "./helpers/users";

test("front desk finds a guest by email and edits their phone", async ({ page }) => {
  const guest = await createTestUser({ role: "customer" });
  const staff = await createTestUser({ role: "editor" });
  const frontDesk = await loginAsStaff(page, "front_desk");

  await page.goto("/admin/guests");
  await page.getByLabel("Search guests").fill(guest.email.slice(0, 22));
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page).toHaveURL(/\/admin\/guests\?q=/);
  const table = page.getByRole("table", { name: "Guests" });
  await expect(table.getByRole("row")).toHaveCount(2); // header + one guest
  await expect(table.getByRole("cell", { name: guest.email })).toBeVisible();

  // staff accounts are never listed
  await page.goto(`/admin/guests?q=${encodeURIComponent(staff.email)}`);
  await expect(page.getByText("No guests found.")).toBeVisible();

  await page.goto(`/admin/guests?q=${encodeURIComponent(guest.email)}`);
  await table.getByRole("link", { name: guest.fullName }).click();
  await expect(page.getByRole("heading", { name: guest.fullName })).toBeVisible();
  await expect(page.getByText("Bookings will appear here from Phase 4.")).toBeVisible();
  await page.getByRole("textbox", { name: "Phone" }).fill("+91 98470 55555");
  await page.getByRole("button", { name: "Save guest" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved." })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("textbox", { name: "Phone" })).toHaveValue("+91 98470 55555");

  const audit = await auditRows("guest.updated", frontDesk.id);
  expect(audit).toHaveLength(1);
  expect(audit[0].entity_id).toBe(guest.id);
  expect((audit[0].metadata as { fields: string[] }).fields).toEqual(["phone"]);
  expect(JSON.stringify(audit[0].metadata)).not.toContain("98470");
});

test("a bad phone number is explained", async ({ page }) => {
  const guest = await createTestUser({ role: "customer" });
  await loginAsStaff(page, "manager");
  await page.goto(`/admin/guests/${guest.id}`);
  await page.getByRole("textbox", { name: "Phone" }).fill("call me");
  await page.getByRole("button", { name: "Save guest" }).click();
  await expect(page.getByText("Enter a valid phone number.")).toBeVisible();
});

test("editors and customers cannot open guests", async ({ page, browser }) => {
  await loginAsStaff(page, "editor");
  await page.goto("/admin/guests");
  await expect(page).toHaveURL(/\/admin\/dashboard\?error=forbidden$/);

  const customer = await createTestUser({ role: "customer" });
  const other = await browser.newPage();
  await other.goto("/login");
  await other.getByLabel("Email").fill(customer.email);
  await other.getByLabel("Password").fill(customer.password);
  await other.getByRole("button", { name: "Log in" }).click();
  await expect(other).not.toHaveURL(/\/login/);
  await other.goto("/admin/guests");
  await expect(other).toHaveURL(/\/admin\/login\?error=forbidden$/);
  await other.close();
});
