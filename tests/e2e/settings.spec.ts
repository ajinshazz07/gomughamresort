import { expect, test } from "@playwright/test";
import { refreshPublicCms } from "./helpers/cms";
import { loginAsStaff } from "./helpers/staff";
import { serviceClient } from "./helpers/supabase-admin";

async function resetSettings(values: Record<string, string>) {
  for (const [key, value] of Object.entries(values)) {
    await serviceClient().from("site_settings").update({ setting_value: value }).eq("setting_key", key);
  }
  await refreshPublicCms();
}

test("an admin changes contact details and the footer shows them", async ({ page }) => {
  const admin = await loginAsStaff(page, "admin");
  await page.goto("/admin/settings");
  await page.getByLabel("Phone").fill("+91 98470 12345");
  await page.getByLabel("Check-in time").fill("13:00");
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Settings saved." })).toBeVisible();

  try {
    await page.goto("/");
    const footer = page.getByRole("contentinfo");
    await expect(footer.getByText("+91 98470 12345")).toBeVisible();
    await expect(footer.getByText("Check-in: 13:00")).toBeVisible();

    const { data } = await serviceClient()
      .from("admin_audit_logs")
      .select("metadata")
      .eq("action", "settings.updated")
      .eq("actor_id", admin.id);
    expect(data).toHaveLength(1);
    expect((data![0].metadata as { keys: string[] }).keys.sort()).toEqual(["check_in_time", "phone"]);
  } finally {
    await resetSettings({ phone: "", check_in_time: "14:00" });
  }
});

test("an invalid email is refused", async ({ page }) => {
  await loginAsStaff(page, "admin");
  await page.goto("/admin/settings");
  await page.getByLabel("Email").fill("nope");
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByText("Enter a valid email address.")).toBeVisible();
});

test("a manager can see the settings but not change them", async ({ page }) => {
  await loginAsStaff(page, "manager");
  await page.goto("/admin/settings");
  await expect(page.getByText("Only an admin can change these settings.")).toBeVisible();
  await expect(page.getByLabel("Phone")).toBeDisabled();
  await expect(page.getByRole("button", { name: "Save settings" })).toHaveCount(0);
});

test("an editor is turned away from settings", async ({ page }) => {
  await loginAsStaff(page, "editor");
  await page.goto("/admin/settings");
  await expect(page).toHaveURL(/\/admin\/dashboard\?error=forbidden$/);
});
