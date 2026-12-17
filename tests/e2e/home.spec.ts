import { expect, test } from "@playwright/test";

test("the home page shows the room cards, each linking to its room page", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const accommodation = page.locator("#accommodation");
  for (const name of ["Deluxe Sea View", "Garden Cottage", "Family Suite"]) {
    await expect(accommodation.getByRole("heading", { level: 3, name })).toBeVisible();
  }
  await accommodation
    .locator("article")
    .filter({ has: page.getByRole("heading", { name: "Garden Cottage" }) })
    .getByRole("link", { name: "Explore suite" })
    .click();
  await expect(page).toHaveURL(/\/rooms\/garden-cottage$/);
  await expect(page.getByRole("heading", { level: 1, name: "Garden Cottage" })).toBeVisible();
});

test("the hero availability bar opens the booking page with the chosen dates", async ({ page }) => {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.locator("#hero-in").fill("2027-02-10");
  await page.locator("#hero-out").fill("2027-02-12");
  await page.getByRole("form", { name: "Suite availability search" }).first().getByRole("button", { name: "Check availability" }).click();
  await expect(page).toHaveURL(/\/book\?.*checkIn=2027-02-10.*checkOut=2027-02-12.*adults=2/);
});

test("the MENU panel lists the sections, the rooms and the booking pages", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Menu" }).click();
  const menu = page.getByRole("dialog", { name: "Menu" });
  for (const name of ["About", "Accommodation", "Gallery", "All rooms & rates", "My bookings & payment status"]) {
    await expect(menu.getByRole("link", { name })).toBeVisible();
  }
});
