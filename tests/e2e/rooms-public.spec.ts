import { expect, test } from "@playwright/test";
import { publishTestPage, refreshPublicCms, uniqueSlug } from "./helpers/cms";
import { createTestMedia } from "./helpers/media";
import { createTestRoomType, shortId } from "./helpers/rooms";
import { loginAsStaff } from "./helpers/staff";

test("active room types are listed and get their own page until hidden", async ({ page, browser }) => {
  const alt = `Room photo ${shortId()}`;
  const photo = await createTestMedia(alt);
  const rt = await createTestRoomType({ name: `Lagoon Suite ${shortId()}`, maxAdults: 2, maxChildren: 1, maxOccupancy: 3, imageIds: [photo.id] });
  await refreshPublicCms();

  const visitor = await browser.newPage();
  await visitor.goto("/rooms");
  const card = visitor.getByRole("listitem").filter({ has: visitor.getByRole("heading", { name: rt.name }) });
  await expect(card.getByText("Up to 3 guests")).toBeVisible();
  await expect(card.getByRole("img", { name: alt })).toBeVisible();
  await card.getByRole("link", { name: rt.name }).click();
  await expect(visitor).toHaveURL(new RegExp(`/rooms/${rt.slug}$`));
  await expect(visitor.getByRole("heading", { level: 1, name: rt.name })).toBeVisible();
  await expect(visitor.getByText("Room only", { exact: true })).toBeVisible();
  await expect(visitor.getByText("Room only (EP)")).toBeVisible();
  await expect(visitor.getByText("Free cancellation up to 7 days before arrival.")).toBeVisible();
  await expect(visitor).toHaveTitle(new RegExp(rt.name));

  await loginAsStaff(page, "manager");
  await page.goto(`/admin/rooms/types/${rt.id}`);
  await page.getByLabel("Show on the website").uncheck();
  await page.getByRole("button", { name: "Save room type" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved." })).toBeVisible();

  await visitor.goto("/rooms");
  await expect(visitor.getByRole("heading", { name: rt.name })).toHaveCount(0);
  const res = await visitor.goto(`/rooms/${rt.slug}`);
  expect(res?.status()).toBe(404);
});

test("a room cards section on a CMS page shows active room types only", async ({ page }) => {
  const shown = await createTestRoomType({ name: `Shown ${shortId()}` });
  const hidden = await createTestRoomType({ name: `Hidden ${shortId()}`, active: false });
  const slug = uniqueSlug("e2e-room-cards");
  await publishTestPage({ slug, title: "Stay", sections: [{ type: "room_cards", content: { heading: "Stay with us", roomTypeIds: [shown.id, hidden.id] } }] });

  await page.goto(`/${slug}`);
  await expect(page.getByRole("heading", { name: "Stay with us" })).toBeVisible();
  await expect(page.getByRole("link", { name: shown.name })).toHaveAttribute("href", `/rooms/${shown.slug}`);
  await expect(page.getByText(hidden.name)).toHaveCount(0);
});
