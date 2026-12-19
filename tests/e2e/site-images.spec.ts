import { expect, test } from "@playwright/test";
import { refreshPublicCms } from "./helpers/cms";
import { createTestMedia, getMediaRow } from "./helpers/media";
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

test("a photo can be deleted from the Site images picker, but not while it is showing on the site", async ({ page }) => {
  const usedAlt = `Showing ${Date.now()}`;
  const spareAlt = `Spare ${Date.now()}`;
  const used = await createTestMedia(usedAlt, "tests/e2e/fixtures/sample.jpg");
  const spare = await createTestMedia(spareAlt, "tests/e2e/fixtures/sample-2.jpg");
  await serviceClient().from("site_settings").update({ setting_value: used.id }).eq("setting_key", "image.wellness");
  await refreshPublicCms();
  await loginAsStaff(page, "editor");
  try {
    await page.goto("/admin/site-images");
    const card = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: "Wellness photo" }) });
    await card.getByRole("button", { name: "Choose image" }).click();
    // The photo in use has no Delete button; the spare one does.
    const tiles = card.getByRole("list", { name: "Media library choices" }).getByRole("listitem");
    const spareTile = tiles.filter({ has: page.getByRole("button", { name: `Select ${spareAlt}` }) });
    await spareTile.getByRole("button", { name: "Delete" }).click();
    await spareTile.getByRole("button", { name: "Yes, delete" }).click();
    await expect(spareTile).toHaveCount(0);
    expect(await getMediaRow(spare.id)).toBeNull();

    // In the full library the same in-use photo is refused with a plain message naming the spot.
    await page.goto("/admin/cms/media");
    const item = page.getByRole("list", { name: "Media library" }).getByRole("listitem").filter({ has: page.getByAltText(usedAlt, { exact: true }) });
    await item.getByRole("button", { name: "Delete" }).click();
    await item.getByRole("button", { name: "Yes, delete" }).click();
    await expect(item.getByRole("alert")).toContainText("Wellness photo");
    expect(await getMediaRow(used.id)).not.toBeNull();
  } finally {
    await resetSlot("wellness");
  }
});
