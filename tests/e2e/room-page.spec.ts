import { expect, test } from "@playwright/test";

test("the booking card stays on screen while the room details scroll", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/rooms/deluxe-sea-view");
  const card = page.getByRole("complementary", { name: "Book this room" });
  const tabs = page.getByRole("navigation", { name: "Room sections" });
  await tabs.getByRole("link", { name: "Ways to stay" }).click();
  await expect(tabs.getByRole("link", { name: "Ways to stay" })).toHaveAttribute("aria-current", "location");
  await expect(card).toBeInViewport({ ratio: 1 });
  await tabs.getByRole("link", { name: "Policies" }).click();
  await expect(card).toBeInViewport({ ratio: 1 });
});
