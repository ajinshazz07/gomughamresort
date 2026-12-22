import { expect, test } from "@playwright/test";

test("a missing page, room or occasion answers 404 and shows a way home", async ({ page }) => {
  for (const path of ["/nothing-here", "/rooms/nothing", "/occasions/nothing", "/a/b/c"]) {
    expect((await page.goto(path))?.status(), path).toBe(404);
    await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
    await expect(page.getByRole("banner")).toHaveCount(1);
  }
  await page.screenshot({ path: "test-results/not-found.png" });
  await page.getByRole("link", { name: "Back to home" }).click();
  await expect(page).toHaveURL(/\/$/);
});
