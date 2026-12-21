import { expect, test, type Page } from "@playwright/test";
import { createDraftPage, publishTestPage, uniqueSlug } from "./helpers/cms";
import { loginAsStaff } from "./helpers/staff";

const section = (page: Page, n: number) => page.getByRole("region", { name: new RegExp(`^Section ${n}:`) });

async function createPage(page: Page, title: string) {
  await page.goto("/admin/cms/new");
  await page.getByLabel("Title").fill(title);
  await page.getByRole("button", { name: "Create page" }).click();
  await expect(page).toHaveURL(/\/admin\/cms\/pages\/[0-9a-f-]{36}$/);
}

async function addSection(page: Page, label: string) {
  await page.getByLabel("Section type").selectOption({ label });
  await page.getByRole("button", { name: "Add section" }).click();
}

test.beforeEach(async ({ page }) => {
  await loginAsStaff(page, "editor");
});

test("an editor creates a draft page; the address is filled from the title", async ({ page }) => {
  const ts = Date.now();
  await page.goto("/admin/cms");
  await page.getByRole("link", { name: "New page" }).click();
  await page.getByLabel("Title").fill(`Spa ${ts}`);
  await expect(page.getByLabel("Address")).toHaveValue(`spa-${ts}`);
  await page.getByRole("button", { name: "Create page" }).click();
  await expect(page).toHaveURL(/\/admin\/cms\/pages\/[0-9a-f-]{36}$/);
  await page.goto("/admin/cms");
  const row = page.getByRole("row").filter({ hasText: `Spa ${ts}` });
  await expect(row.getByText("Draft", { exact: true })).toBeVisible();
});

test("reserved and duplicate addresses are refused", async ({ page }) => {
  await page.goto("/admin/cms/new");
  await page.getByLabel("Title").fill("Admin");
  await page.getByLabel("Address").fill("admin");
  await page.getByRole("button", { name: "Create page" }).click();
  await expect(page.getByText("That address is reserved. Choose another.")).toBeVisible();

  const taken = uniqueSlug("e2e-taken");
  await createDraftPage({ slug: taken, title: "Taken", sections: [] });
  await page.getByLabel("Address").fill(taken);
  await page.getByRole("button", { name: "Create page" }).click();
  await expect(page.getByText("Another page already uses that address.")).toBeVisible();
});

test("sections are saved, kept in order and can be moved", async ({ page }) => {
  const ts = Date.now();
  await createPage(page, `Sections ${ts}`);

  await addSection(page, "Hero banner");
  await section(page, 1).getByLabel("Heading").fill(`Welcome ${ts}`);
  await section(page, 1).getByRole("button", { name: "Save section" }).click();
  await expect(section(page, 1).getByText("Saved.")).toBeVisible();

  await addSection(page, "Text");
  await section(page, 2).getByLabel("Text", { exact: true }).fill(`Body ${ts}`);
  await section(page, 2).getByRole("button", { name: "Save section" }).click();
  await expect(section(page, 2).getByText("Saved.")).toBeVisible();

  await page.reload();
  await expect(section(page, 1)).toHaveAccessibleName(/Hero banner/);
  await expect(section(page, 1).getByLabel("Heading")).toHaveValue(`Welcome ${ts}`);
  await expect(section(page, 2).getByLabel("Text", { exact: true })).toHaveValue(`Body ${ts}`);

  await section(page, 2).getByRole("button", { name: "Move up" }).click();
  await expect(section(page, 1)).toHaveAccessibleName(/Text/);
  await page.reload();
  await expect(section(page, 1)).toHaveAccessibleName(/Text/);
  await expect(section(page, 2)).toHaveAccessibleName(/Hero banner/);

  page.once("dialog", (d) => d.accept());
  await section(page, 2).getByRole("button", { name: "Delete section" }).click();
  await expect(section(page, 2)).toHaveCount(0);
});

test("an unsafe button link is refused and nothing is saved", async ({ page }) => {
  await createPage(page, `CTA ${Date.now()}`);
  await addSection(page, "Call to action");
  const cta = section(page, 1);
  await cta.getByLabel("Heading").fill("Book now");
  await cta.getByLabel("Button text").fill("Go");
  await cta.getByLabel("Button link").fill("javascript:alert(1)");
  await cta.getByRole("button", { name: "Save section" }).click();
  await expect(cta.getByText("Use a page path like /contact, or an https://, mailto: or tel: link.")).toBeVisible();
  await page.reload();
  await expect(section(page, 1).getByLabel("Heading")).toHaveValue("");
});

test("a published page's address is locked until it is unpublished", async ({ page }) => {
  const id = await publishTestPage({ slug: uniqueSlug("e2e-locked"), title: "Locked", sections: [{ type: "text", content: { body: "x" } }] });
  await page.goto(`/admin/cms/pages/${id}`);
  await page.getByLabel("Address").fill(uniqueSlug("e2e-moved"));
  await page.getByRole("button", { name: "Save page settings" }).click();
  await expect(page.getByText("Unpublish this page before changing its address.")).toBeVisible();
});

test("page SEO settings are saved", async ({ page }) => {
  await createPage(page, `SEO ${Date.now()}`);
  await page.getByLabel("SEO title").fill("Ayurveda at Kovalam");
  await page.getByLabel("Meta description").fill("Treatments by the sea.");
  await page.getByLabel("Hide from search engines").check();
  await page.getByRole("button", { name: "Save page settings" }).click();
  await expect(page.getByText("Page settings saved.")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("SEO title")).toHaveValue("Ayurveda at Kovalam");
  await expect(page.getByLabel("Hide from search engines")).toBeChecked();
});

// ---------------------------------------------------------------- publishing (Task 6)

async function pageIdFromUrl(page: Page) {
  return page.url().split("/").pop()!;
}

async function publish(page: Page) {
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Publish", exact: true }).click();
}

test("acceptance: an edit reaches the site only after Publish", async ({ page, browser }) => {
  const ts = Date.now();
  await createPage(page, `Yoga ${ts}`);
  const id = await pageIdFromUrl(page);
  await addSection(page, "Hero banner");
  await section(page, 1).getByLabel("Heading").fill("Sunrise yoga");
  await section(page, 1).getByRole("button", { name: "Save section" }).click();
  await expect(section(page, 1).getByText("Saved.")).toBeVisible();

  await publish(page);
  await expect(page.getByRole("status").filter({ hasText: "Published." })).toBeVisible();

  const visitor = await browser.newPage();
  await visitor.goto(`/yoga-${ts}`);
  await expect(visitor.getByRole("heading", { name: "Sunrise yoga" })).toBeVisible();

  // Review Focus #1: a saved draft does not change the live page
  await section(page, 1).getByLabel("Heading").fill("Sunset yoga");
  await section(page, 1).getByRole("button", { name: "Save section" }).click();
  await expect(section(page, 1).getByText("Saved.")).toBeVisible();
  await expect(page.getByText("Published · unpublished changes")).toBeVisible();

  await visitor.reload();
  await expect(visitor.getByRole("heading", { name: "Sunrise yoga" })).toBeVisible();
  await expect(visitor.getByText("Sunset yoga")).toHaveCount(0);

  const preview = await page.context().newPage();
  await preview.goto(`/admin/preview/pages/${id}`);
  await expect(preview.getByText("Preview — not published")).toBeVisible();
  await expect(preview.getByRole("heading", { name: "Sunset yoga" })).toBeVisible();

  await publish(page);
  await expect(page.getByRole("status").filter({ hasText: "Published." })).toBeVisible();
  await visitor.reload();
  await expect(visitor.getByRole("heading", { name: "Sunset yoga" })).toBeVisible();

  const { serviceClient } = await import("./helpers/supabase-admin");
  const { count } = await serviceClient()
    .from("admin_audit_logs")
    .select("id", { count: "exact", head: true })
    .eq("action", "cms.page_published")
    .eq("entity_id", id);
  expect(count).toBe(2);
});

test("publishing is refused while a section is incomplete", async ({ page }) => {
  const ts = Date.now();
  await createPage(page, `Broken ${ts}`);
  await addSection(page, "Text");
  await section(page, 1).getByLabel("Text", { exact: true }).fill("Hello");
  await section(page, 1).getByRole("button", { name: "Save section" }).click();
  await expect(section(page, 1).getByText("Saved.")).toBeVisible();
  await addSection(page, "Gallery");
  await expect(section(page, 2)).toBeVisible();

  await publish(page);
  await expect(page.getByRole("alert").filter({ hasText: "Section 2" })).toContainText("Add at least one image.");
  expect((await page.request.get(`/broken-${ts}`)).status()).toBe(404);
});

test("unpublishing takes the page off the site", async ({ page }) => {
  const slug = uniqueSlug("e2e-unpub");
  const id = await publishTestPage({ slug, title: "Unpublish me", sections: [{ type: "text", content: { body: "Live" } }] });
  expect((await page.request.get(`/${slug}`)).status()).toBe(200);

  await page.goto(`/admin/cms/pages/${id}`);
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Unpublish" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Unpublished." })).toBeVisible();
  expect((await page.request.get(`/${slug}`)).status()).toBe(404);

  await page.goto("/admin/cms");
  await expect(page.getByRole("row").filter({ hasText: "Unpublish me" }).first().getByText("Draft", { exact: true })).toBeVisible();
});

// ---------------------------------------------------------------- review fixes

test("menu changes on a published page wait for Publish", async ({ page, browser }) => {
  const slug = uniqueSlug("e2e-menu");
  const title = `Menu ${slug}`;
  const id = await publishTestPage({ slug, title, sections: [{ type: "text", content: { body: "x" } }] });
  const header = async () => {
    const v = await browser.newPage();
    await v.setViewportSize({ width: 1024, height: 800 });
    await v.goto("/");
    await v.waitForLoadState("networkidle");
    await v.getByRole("banner").getByRole("button", { name: "Menu" }).click();
    const count = await v.getByRole("dialog", { name: "Menu" }).getByRole("link", { name: title }).count();
    await v.close();
    return count;
  };

  await page.goto(`/admin/cms/pages/${id}`);
  await page.getByLabel("Show in the site menu").check();
  await page.getByRole("button", { name: "Save page settings" }).click();
  await expect(page.getByText("Page settings saved.")).toBeVisible();

  const { refreshPublicCms } = await import("./helpers/cms");
  await refreshPublicCms(); // any other change that refreshes the public cache
  expect(await header()).toBe(0);

  await publish(page);
  await expect(page.getByRole("status").filter({ hasText: "Published." })).toBeVisible();
  expect(await header()).toBe(1);
});

test("Publish is held back while a section has unsaved edits", async ({ page }) => {
  const ts = Date.now();
  await createPage(page, `Unsaved ${ts}`);
  await addSection(page, "Hero banner");
  await section(page, 1).getByLabel("Heading").fill("Saved heading");
  await section(page, 1).getByRole("button", { name: "Save section" }).click();
  await expect(section(page, 1).getByText("Saved.")).toBeVisible();

  await section(page, 1).getByLabel("Heading").fill("Typo fixed but not saved");
  await expect(section(page, 1).getByText("Unsaved changes")).toBeVisible();
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Save" })).toHaveText("Save or undo the changes in section 1 before publishing.");
  expect((await page.request.get(`/unsaved-${ts}`)).status()).toBe(404);
});
