import { expect, test, type Page } from "@playwright/test";
import { publishTestPage, uniqueSlug } from "./helpers/cms";
import { createTestMedia, getMediaRow, publicMediaUrl } from "./helpers/media";
import { loginAsStaff } from "./helpers/staff";

const library = (page: Page) => page.getByRole("list", { name: "Media library" });
const itemFor = (page: Page, alt: string) => library(page).getByRole("listitem").filter({ has: page.getByAltText(alt, { exact: true }) });

test.beforeEach(async ({ page }) => {
  await loginAsStaff(page, "editor");
});

test("an editor uploads an image with alt text", async ({ page }) => {
  const alt = `Pool at sunset ${Date.now()}`;
  await page.goto("/admin/cms/media");
  await page.getByLabel("Image file").setInputFiles("tests/e2e/fixtures/sample.jpg");
  await page.getByLabel("Alt text").first().fill(alt);
  await page.getByRole("button", { name: "Upload" }).click();
  await expect(itemFor(page, alt)).toBeVisible();
  await expect(itemFor(page, alt).getByText("320 × 240")).toBeVisible();
});

test("a file that is not an image is refused and nothing is stored", async ({ page }) => {
  await page.goto("/admin/cms/media");
  const before = await library(page).getByRole("listitem").count();
  await page.getByLabel("Image file").setInputFiles("tests/e2e/fixtures/not-an-image.jpg");
  await page.getByLabel("Alt text").first().fill("Not really");
  await page.getByRole("button", { name: "Upload" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Upload" })).toHaveText("Upload a JPEG, PNG, WebP or AVIF image.");
  await page.reload();
  await expect(library(page).getByRole("listitem")).toHaveCount(before);
});

test("an image used on a published page cannot be deleted", async ({ page }) => {
  const alt = `In use ${Date.now()}`;
  const media = await createTestMedia(alt);
  const title = `Gallery page ${Date.now()}`;
  await publishTestPage({ slug: uniqueSlug("e2e-gallery"), title, sections: [{ type: "gallery", content: { imageIds: [media.id] } }] });

  await page.goto("/admin/cms/media");
  await itemFor(page, alt).getByRole("button", { name: "Delete" }).click();
  await itemFor(page, alt).getByRole("button", { name: "Yes, delete" }).click();
  await expect(itemFor(page, alt).getByRole("alert")).toContainText(title);
  expect(await getMediaRow(media.id)).not.toBeNull();
});

test("replacing a photo keeps the published page working without republishing", async ({ page }) => {
  const alt = `Replace me ${Date.now()}`;
  const media = await createTestMedia(alt);
  const slug = uniqueSlug("e2e-replace");
  await publishTestPage({ slug, title: "Replace", sections: [{ type: "image", content: { imageId: media.id } }] });

  await page.goto(`/${slug}`);
  const oldSrc = await page.getByAltText(alt).getAttribute("src");

  await page.goto("/admin/cms/media");
  await itemFor(page, alt).getByLabel("Replace file").setInputFiles("tests/e2e/fixtures/sample-2.jpg");
  await expect(itemFor(page, alt).getByText("Replaced.")).toBeVisible();

  const row = await getMediaRow(media.id);
  expect(row?.storage_path).not.toBe(media.storage_path);
  expect((await page.request.get(publicMediaUrl(media.storage_path))).ok()).toBe(false); // old file removed

  await page.goto(`/${slug}`);
  const img = page.getByAltText(alt);
  await expect(img).toBeVisible();
  expect(await img.getAttribute("src")).not.toBe(oldSrc);
  await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
});

test("an unused image can be deleted and its file is removed", async ({ page }) => {
  const alt = `Unused ${Date.now()}`;
  const media = await createTestMedia(alt);
  await page.goto("/admin/cms/media");
  await itemFor(page, alt).getByRole("button", { name: "Delete" }).click();
  await itemFor(page, alt).getByRole("button", { name: "Yes, delete" }).click();
  await expect(itemFor(page, alt)).toHaveCount(0);
  expect(await getMediaRow(media.id)).toBeNull();
  expect((await page.request.get(publicMediaUrl(media.storage_path))).ok()).toBe(false);
});

test("an editor can change alt text", async ({ page }) => {
  const alt = `Old alt ${Date.now()}`;
  const media = await createTestMedia(alt);
  await page.goto("/admin/cms/media");
  const item = itemFor(page, alt);
  await item.getByLabel("Alt text").fill(`New alt ${alt}`);
  await item.getByRole("button", { name: "Save alt text" }).click();
  await expect(page.getByAltText(`New alt ${alt}`)).toBeVisible();
  expect((await getMediaRow(media.id))?.alt_text).toBe(`New alt ${alt}`);
});

test("a replacement file over 5 MB is refused with a clear message", async ({ page }, testInfo) => {
  const alt = `Too big ${Date.now()}`;
  const media = await createTestMedia(alt);
  const big = testInfo.outputPath("big.jpg");
  const { writeFileSync } = await import("node:fs");
  const bytes = Buffer.alloc(8 * 1024 * 1024, 0);
  bytes.set([0xff, 0xd8, 0xff, 0xe0]);
  writeFileSync(big, bytes);

  await page.goto("/admin/cms/media");
  await itemFor(page, alt).getByLabel("Replace file").setInputFiles(big);
  await expect(itemFor(page, alt).getByRole("alert")).toHaveText("Images must be 5 MB or smaller.");
  expect((await getMediaRow(media.id))?.storage_path).toBe(media.storage_path);

  await page.getByLabel("Image file").setInputFiles(big);
  await page.getByRole("button", { name: "Upload" }).click();
  await expect(page.locator("form").filter({ has: page.getByLabel("Image file") }).getByRole("alert")).toHaveText("Images must be 5 MB or smaller.");
});

test("Delete asks first, and Keep it leaves the photo in the library", async ({ page }) => {
  const alt = `Keep me ${Date.now()}`;
  const media = await createTestMedia(alt);
  await page.goto("/admin/cms/media");
  const card = itemFor(page, alt);
  await card.getByRole("button", { name: "Delete" }).click();
  await expect(card.getByText("Delete this photo for good?")).toBeVisible();
  await card.getByRole("button", { name: "Keep it" }).click();
  await expect(card.getByRole("button", { name: "Delete" })).toBeVisible();
  expect(await getMediaRow(media.id)).not.toBeNull();
});
