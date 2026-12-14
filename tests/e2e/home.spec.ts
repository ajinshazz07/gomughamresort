import { expect, test } from "@playwright/test";

test("the home page shows the room cards, each linking to its room page", async ({ page }) => {
  await page.goto("/");
  const rooms = page.getByRole("list", { name: "Our rooms" });
  await expect(page.getByRole("heading", { level: 2, name: "Our rooms" })).toBeVisible();
  for (const name of ["Deluxe Sea View", "Garden Cottage", "Family Suite"]) {
    await expect(rooms.getByRole("link", { name })).toBeVisible();
  }
  await expect(rooms.getByRole("listitem").filter({ has: page.getByRole("heading", { level: 3 }) })).toHaveCount(3);
  await rooms.getByRole("link", { name: "Garden Cottage" }).click();
  await expect(page).toHaveURL(/\/rooms\/garden-cottage$/);
  await expect(page.getByRole("heading", { level: 1, name: "Garden Cottage" })).toBeVisible();
});
