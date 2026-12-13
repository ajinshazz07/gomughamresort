import { expect, test, type Page } from "@playwright/test";
import { publishTestPage, uniqueSlug } from "./helpers/cms";
import { loginAsStaff } from "./helpers/staff";

const adminItem = (page: Page, name: string) =>
  page.getByRole("list", { name: "Facilities" }).getByRole("listitem").filter({ has: page.getByRole("heading", { name, exact: true }) });

async function addFacility(page: Page, name: string, icon: string) {
  await page.getByLabel("Name").first().fill(name);
  await page.getByLabel("Description").first().fill(`${name} description`);
  await page.getByLabel("Icon").first().selectOption(icon);
  await page.getByRole("button", { name: "Add facility" }).click();
  await expect(adminItem(page, name)).toBeVisible();
}

test("facilities appear on the site only when published, in their order", async ({ page }) => {
  const ts = Date.now();
  const pool = `Infinity pool ${ts}`;
  const spa = `Spa ${ts}`;
  const slug = uniqueSlug("e2e-facilities");
  await publishTestPage({ slug, title: "Facilities", sections: [{ type: "facilities", content: { heading: "Our facilities" } }] });

  await loginAsStaff(page, "editor");
  await page.goto("/admin/cms/facilities");
  await addFacility(page, spa, "flower-2");
  await addFacility(page, pool, "waves");
  await expect(adminItem(page, pool).getByText("Hidden")).toBeVisible();

  const visitor = await page.context().browser()!.newPage();
  await visitor.goto(`/${slug}`);
  await expect(visitor.getByText(pool)).toHaveCount(0);

  await adminItem(page, spa).getByRole("button", { name: "Publish" }).click();
  await expect(adminItem(page, spa).getByText("Shown on site")).toBeVisible();
  await adminItem(page, pool).getByRole("button", { name: "Publish" }).click();
  await expect(adminItem(page, pool).getByText("Shown on site")).toBeVisible();

  await visitor.reload();
  const names = visitor.getByRole("list", { name: "Facilities" }).getByRole("heading");
  await expect(names.filter({ hasText: pool })).toBeVisible();
  let order = await names.allTextContents();
  expect(order.indexOf(spa)).toBeLessThan(order.indexOf(pool));

  await adminItem(page, pool).getByRole("button", { name: "Move up" }).click();
  await expect.poll(async () => {
    const admin = await page.getByRole("list", { name: "Facilities" }).getByRole("heading").allTextContents();
    return admin.indexOf(pool) < admin.indexOf(spa);
  }).toBe(true);

  await visitor.reload();
  order = await names.allTextContents();
  expect(order.indexOf(pool)).toBeLessThan(order.indexOf(spa));
});

test("an editor can edit and delete a facility", async ({ page }) => {
  const name = `Gym ${Date.now()}`;
  await loginAsStaff(page, "editor");
  await page.goto("/admin/cms/facilities");
  await addFacility(page, name, "dumbbell");
  await adminItem(page, name).getByRole("button", { name: "Edit" }).click();
  await adminItem(page, name).getByLabel("Name").fill(`${name} and pool`);
  await page.getByRole("button", { name: "Save facility" }).click();
  await expect(adminItem(page, `${name} and pool`)).toBeVisible();

  page.once("dialog", (d) => d.accept());
  await adminItem(page, `${name} and pool`).getByRole("button", { name: "Delete" }).click();
  await expect(adminItem(page, `${name} and pool`)).toHaveCount(0);
});

test("a facility's photo shows on the site", async ({ page }) => {
  const { createTestMedia } = await import("./helpers/media");
  const { serviceClient } = await import("./helpers/supabase-admin");
  const { refreshPublicCms } = await import("./helpers/cms");
  const alt = `Facility photo ${Date.now()}`;
  const media = await createTestMedia(alt);
  await serviceClient().from("facilities").insert({ name: `Photo facility ${Date.now()}`, icon: "waves", image_id: media.id, is_published: true });
  const slug = uniqueSlug("e2e-fac-photo");
  await publishTestPage({ slug, title: "Facility photo", sections: [{ type: "facilities", content: {} }] });
  await refreshPublicCms();
  await page.goto(`/${slug}`);
  await expect(page.getByAltText(alt)).toBeVisible();
});
