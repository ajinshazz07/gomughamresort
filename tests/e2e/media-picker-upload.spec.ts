import { expect, test } from "@playwright/test";
import { serviceClient } from "./helpers/supabase-admin";
import { loginAsStaff } from "./helpers/staff";

const shortId = () => Math.random().toString(36).slice(2, 7);

test("a manager uploads a room photo from the device inside the picker and it is chosen at once", async ({ page }) => {
  const alt = `Sea view balcony ${shortId()}`;
  await loginAsStaff(page, "manager");
  await page.goto("/admin/rooms/types/new");
  await page.getByRole("button", { name: "Choose images" }).click();

  await page.getByLabel("Upload from this device").setInputFiles("tests/e2e/fixtures/sample.jpg");
  await page.getByLabel("Describe the photo").fill(alt);
  await page.getByRole("button", { name: "Upload and use" }).click();

  const chosen = page.getByRole("list", { name: "Photos: chosen" });
  await expect(chosen.getByRole("img", { name: alt })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "Uploaded and chosen." })).toBeVisible();
  // It is in the library too, for later use.
  await expect(page.getByRole("button", { name: `Unselect ${alt}` })).toBeVisible();
  const { data } = await serviceClient().from("media_library").select("id").eq("alt_text", alt);
  expect(data).toHaveLength(1);
});

test("an editor sets a hero background from the device; a bad file is explained", async ({ page }) => {
  await loginAsStaff(page, "editor");
  await page.goto("/admin/cms");
  await page.getByRole("link", { name: "Home" }).first().click();
  const picker = page.getByRole("group", { name: "Background image" }).first();
  await picker.getByRole("button", { name: "Choose image" }).click();

  await picker.getByLabel("Upload from this device").setInputFiles("tests/e2e/fixtures/not-an-image.jpg");
  await picker.getByRole("button", { name: "Upload and use" }).click();
  await expect(picker.getByRole("alert")).toBeVisible();

  const alt = `Beach at dawn ${shortId()}`;
  await picker.getByLabel("Upload from this device").setInputFiles("tests/e2e/fixtures/sample-2.jpg");
  await picker.getByLabel("Describe the photo").fill(alt);
  await picker.getByRole("button", { name: "Upload and use" }).click();
  await expect(picker.getByRole("list", { name: "Background image: chosen" }).getByRole("img", { name: alt })).toBeVisible();
  // A single-image picker closes after choosing.
  await expect(picker.getByRole("button", { name: "Choose image" })).toBeVisible();
});
