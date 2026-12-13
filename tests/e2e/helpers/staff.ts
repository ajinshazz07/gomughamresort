import { expect, type Page } from "@playwright/test";
import { createTestUser } from "./users";

type StaffRole = "front_desk" | "editor" | "manager" | "admin";

/** Creates a staff user and signs in through /admin/login. */
export async function loginAsStaff(page: Page, role: StaffRole) {
  const user = await createTestUser({ role });
  await page.goto("/admin/login");
  await page.getByLabel("Email").fill(user.email);
  await page.getByLabel("Password").fill(user.password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/admin\/dashboard$/);
  return user;
}
