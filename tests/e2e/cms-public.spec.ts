import { expect, test } from "@playwright/test";
import { createDraftPage, publishTestPage, uniqueSlug } from "./helpers/cms";

test("a published page shows its sections and SEO title", async ({ page }) => {
  const slug = uniqueSlug("e2e");
  await publishTestPage({
    slug,
    title: "Spa",
    seoTitle: "Ayurvedic Spa in Kovalam",
    sections: [
      { type: "hero", content: { heading: "Unwind by the sea", ctaLabel: "Contact us", ctaHref: "/contact" } },
      { type: "text", content: { heading: "Treatments", body: "Abhyanga massage.\n\nShirodhara therapy." } },
      { type: "cta", content: { heading: "Ready to relax?", buttonLabel: "Call us", buttonHref: "tel:+919847012345" } },
    ],
  });

  const response = await page.goto(`/${slug}`);
  expect(response?.status()).toBe(200);
  await expect(page.getByRole("heading", { name: "Unwind by the sea" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Contact us" })).toHaveAttribute("href", "/contact");
  await expect(page.getByText("Abhyanga massage.")).toBeVisible();
  await expect(page.getByText("Shirodhara therapy.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Call us" })).toHaveAttribute("href", "tel:+919847012345");
  await expect(page).toHaveTitle(/Ayurvedic Spa in Kovalam/);
});

test("a draft page and an unknown page return 404", async ({ page }) => {
  const slug = uniqueSlug("e2e-draft");
  await createDraftPage({ slug, title: "Secret", sections: [{ type: "text", content: { body: "Not yet" } }] });
  expect((await page.goto(`/${slug}`))?.status()).toBe(404);
  expect((await page.goto(`/${uniqueSlug("nope")}`))?.status()).toBe(404);
});

test("a page marked show-in-nav appears in the header", async ({ page }) => {
  const slug = uniqueSlug("e2e-nav");
  await publishTestPage({ slug, title: `Nav ${slug}`, showInNav: true, sections: [{ type: "text", content: { body: "Hi" } }] });
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  // Wide screens show the pages in the header's nav row; there is no Menu button there.
  await expect(page.getByRole("banner").getByRole("navigation", { name: "Main" }).getByRole("link", { name: `Nav ${slug}` })).toHaveAttribute("href", `/${slug}`);
  await expect(page.getByRole("banner").getByRole("button", { name: "Menu" })).toHaveCount(0);
  // Narrower screens keep them in the Menu panel.
  await page.setViewportSize({ width: 1024, height: 800 });
  await page.getByRole("banner").getByRole("button", { name: "Menu" }).click();
  await expect(page.getByRole("dialog", { name: "Menu" }).getByRole("link", { name: `Nav ${slug}` })).toHaveAttribute("href", `/${slug}`);
});

test("script in page text is shown as text and never runs", async ({ page }) => {
  const slug = uniqueSlug("e2e-xss");
  await publishTestPage({ slug, title: "XSS", sections: [{ type: "text", content: { body: "<script>window.__pwned=1</script>" } }] });
  await page.goto(`/${slug}`);
  await expect(page.getByText("<script>window.__pwned=1</script>")).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { __pwned?: number }).__pwned)).toBeUndefined();
});

test("no-index pages are marked and left out of the sitemap", async ({ page, request }) => {
  const hidden = uniqueSlug("e2e-hidden");
  const shown = uniqueSlug("e2e-shown");
  await publishTestPage({ slug: hidden, title: "Hidden", noIndex: true, sections: [{ type: "text", content: { body: "x" } }] });
  await publishTestPage({ slug: shown, title: "Shown", sections: [{ type: "text", content: { body: "x" } }] });

  await page.goto(`/${hidden}`);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);

  const sitemap = await (await request.get("/sitemap.xml")).text();
  expect(sitemap).toContain(`/${shown}`);
  expect(sitemap).not.toContain(`/${hidden}`);
});

test("robots.txt keeps crawlers out of private areas", async ({ request }) => {
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toContain("Disallow: /admin");
  expect(robots).toContain("Disallow: /my-bookings");
  expect(robots).toContain("Sitemap:");
});
