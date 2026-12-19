import { expect, test } from "@playwright/test";
import { refreshPublicCms } from "./helpers/cms";
import { createTestMedia } from "./helpers/media";
import { loginAsStaff } from "./helpers/staff";
import { serviceClient } from "./helpers/supabase-admin";

async function resetSlot(slot: string) {
  await serviceClient().from("site_settings").update({ setting_value: "" }).eq("setting_key", `image.${slot}`);
  await refreshPublicCms();
}

test("an editor replaces the dining photo, sees it on the home page, then goes back to the original", async ({ page }) => {
  const alt = `Dining swap ${Date.now()}`;
  const media = await createTestMedia(alt);
  await loginAsStaff(page, "editor");
  try {
    await page.goto("/admin/site-images");
    const card = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: "Dining photo" }) });
    await expect(card.getByText("Original photo")).toBeVisible();
    await card.getByRole("button", { name: "Choose image" }).click();
    await card.getByRole("button", { name: `Select ${alt}` }).click();
    await expect(card.getByText("Photo changed. It is live on the website.")).toBeVisible();
    await expect(card.getByText("Your photo")).toBeVisible();

    await page.goto("/");
    const dining = page.locator("#dining img").first();
    await expect(dining).toHaveAttribute("alt", alt);
    expect(decodeURIComponent((await dining.getAttribute("src")) ?? "")).toContain(media.storage_path);

    await page.goto("/admin/site-images");
    await card.getByRole("button", { name: "Use the original photo" }).click();
    await expect(card.getByText("Back to the original photo.")).toBeVisible();
    await page.goto("/");
    await expect(page.locator("#dining img").first()).toHaveAttribute("src", /dining-pavilion/);
  } finally {
    await resetSlot("dining");
  }
});

test("front desk does not get the site images screen", async ({ page }) => {
  await loginAsStaff(page, "front_desk");
  await page.goto("/admin/site-images");
  await expect(page.getByRole("heading", { name: "Site images" })).toHaveCount(0);
});
