import { expect, test, type Page } from "@playwright/test";

test("the home page shows the room cards, each linking to its room page and on to checkout", async ({ page }) => {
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
  await page.locator("a:visible", { hasText: "Check dates" }).first().click();
  await expect(page).toHaveURL(/\/book\/room\/garden-cottage$/);
  await expect(page.getByRole("heading", { level: 1, name: "Garden Cottage" })).toBeVisible();
});

test("the hero availability bar prices the rooms for the chosen dates, ready to book", async ({ page }) => {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  const form = page.getByRole("form", { name: "Suite availability search" }).first();
  await form.getByRole("button", { name: /Check-in/ }).click();
  const calendar = form.getByRole("button", { name: "Next month" });
  for (let i = 0; i < 24 && !(await form.getByRole("button", { name: "10 February 2027" }).isVisible()); i++) await calendar.click();
  await form.getByRole("button", { name: "10 February 2027" }).click();
  await form.getByRole("button", { name: "12 February 2027" }).click();
  await form.getByRole("button", { name: "SEARCH" }).click();
  await expect(page).toHaveURL(/\/\?.*checkIn=2027-02-10.*checkOut=2027-02-12.*adults=2.*rooms=1.*#accommodation$/);
  const cottage = page.locator("#accommodation article").filter({ has: page.getByRole("heading", { name: "Garden Cottage" }) });
  await expect(cottage).toContainText("10 Feb → 12 Feb · 2 nights");
  // the dates go with the guest to the room page, its checkout and back
  const dates = "checkIn=2027-02-10&checkOut=2027-02-12&adults=2&children=0&rooms=1";
  await cottage.getByRole("link", { name: "Explore suite" }).click();
  await expect(page).toHaveURL(new RegExp(`/rooms/garden-cottage\\?${dates}$`));
  await page.locator("a:visible", { hasText: "Check dates" }).first().click();
  await expect(page).toHaveURL(new RegExp(`/book/room/garden-cottage\\?${dates}$`));
  await expect(page.locator("#book-check-in:visible")).toHaveValue("2027-02-10");
  await expect(page.getByRole("region", { name: "Your stay" })).toContainText("2 nights");
  await page.getByRole("link", { name: "Back to the room" }).click();
  await expect(page).toHaveURL(new RegExp(`/rooms/garden-cottage\\?${dates}$`));
  await page.goBack();
  await page.goto(`/?${dates}#accommodation`);
  // booking needs an account: signed out, Book leads to log in (no room is held)
  await cottage.getByRole("button", { name: "Book now" }).click();
  await expect(page).toHaveURL(/\/login\?next=.*checkIn%3D2027-02-10/);
});

test("searching without dates stays on the home page and opens the calendar", async ({ page }) => {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  const form = page.getByRole("form", { name: "Suite availability search" }).first();
  await form.getByRole("button", { name: "SEARCH" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(form.getByRole("button", { name: "Next month" })).toBeVisible();
});

test("the MENU panel lists the sections, the rooms and the booking pages", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 800 });
  await page.goto("/");
  await page.getByRole("button", { name: "Menu" }).click();
  const menu = page.getByRole("dialog", { name: "Menu" });
  for (const name of ["About", "Accommodation", "Gallery", "All rooms & rates", "My bookings & payment status"]) {
    await expect(menu.getByRole("link", { name })).toBeVisible();
  }
});

const names = ["Deluxe Sea View", "Garden Cottage", "Family Suite"];
const card = (page: Page, name: string) =>
  page.locator("#accommodation article").filter({ has: page.getByRole("heading", { name }) });

test("on desktop the three room cards sit side by side with lined-up links", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const cards = [], links = [];
  for (const name of names) {
    cards.push((await card(page, name).boundingBox())!);
    links.push((await card(page, name).getByRole("link", { name: "Explore suite" }).boundingBox())!);
  }
  for (const i of [1, 2]) {
    expect(Math.abs(cards[i].y - cards[0].y)).toBeLessThan(2);
    expect(Math.abs(cards[i].height - cards[0].height)).toBeLessThan(2);
    expect(Math.abs(links[i].y - links[0].y)).toBeLessThan(2);
    expect(cards[i].x).toBeGreaterThan(cards[i - 1].x);
  }
  expect(cards[0].height).toBeLessThan(650);
});

test("on a phone the room cards swipe sideways and the next one peeks in", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const first = (await card(page, names[0]).boundingBox())!;
  const second = (await card(page, names[1]).boundingBox())!;
  expect(Math.abs(second.y - first.y)).toBeLessThan(2);
  expect(second.x).toBeGreaterThan(first.x);
  expect(second.x).toBeLessThan(390);
  expect(second.x + second.width).toBeGreaterThan(390);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  await card(page, names[2]).scrollIntoViewIfNeeded();
  await expect(card(page, names[2])).toBeInViewport({ ratio: 0.5 });
});

test("every room card has a Book now button that opens that room's booking page", async ({ page }) => {
  await page.goto("/");
  for (const [name, slug] of [[names[0], "deluxe-sea-view"], [names[1], "garden-cottage"], [names[2], "family-suite"]]) {
    await expect(card(page, name).getByRole("link", { name: "Book now" })).toHaveAttribute("href", `/book/room/${slug}`);
  }
});

test("with dates chosen the priced cards keep their Book buttons lined up", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/?checkIn=2027-02-10&checkOut=2027-02-12&adults=2&children=0&rooms=1#accommodation");
  for (const name of names) await expect(card(page, name).getByRole("button", { name: "Book now" })).toBeVisible();
  // read every position in one go: the page is still scrolling to #accommodation, and separate reads would differ
  const boxes = await page.locator("#accommodation article").evaluateAll((articles) =>
    articles.slice(0, 3).map((a) => ({ buttonY: a.querySelector("button")!.getBoundingClientRect().y, height: a.getBoundingClientRect().height })),
  );
  expect(boxes).toHaveLength(3);
  for (const b of boxes) expect(Math.abs(b.buttonY - boxes[0].buttonY)).toBeLessThan(2);
  expect(boxes[0].height).toBeLessThan(680);
});

test("on a phone, tabbing to the next card's link scrolls it into view", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await card(page, names[0]).getByRole("link", { name: "Explore suite" }).focus();
  for (const name of [names[1], names[2]]) {
    await page.keyboard.press("Tab"); // that card's "Select dates" link
    await expect(card(page, name).getByRole("link", { name: "Select dates to see prices" })).toBeInViewport({ ratio: 1 });
    await page.keyboard.press("Tab"); // that card's "Book now"
    await expect(card(page, name).getByRole("link", { name: "Book now" })).toBeInViewport({ ratio: 1 });
    await page.keyboard.press("Tab");
    const link = card(page, name).getByRole("link", { name: "Explore suite" });
    await expect(link).toBeFocused();
    await expect(link).toBeInViewport({ ratio: 1 });
  }
});

test("the dates and guests survive the trip to a room page and back to accommodation", async ({ page }) => {
  const dates = "checkIn=2027-02-10&checkOut=2027-02-12&adults=3&children=1&rooms=1";
  const ways = [
    () => page.getByRole("link", { name: "Back to accommodation" }).click(),
    () => page.locator("footer").getByRole("link", { name: "Accommodation" }).click(),
    () => page.locator("a[data-book-cta]").click(),
  ];
  for (const back of ways) {
    await page.goto(`/?${dates}#accommodation`);
    await card(page, names[0]).getByRole("link", { name: "Explore suite" }).click();
    await expect(page).toHaveURL(new RegExp(`/rooms/deluxe-sea-view\\?${dates}$`));
    await back();
    await expect(page).toHaveURL(new RegExp(`/\\?${dates}#accommodation$`));
    await expect(page.locator("#accommodation:visible")).toContainText("4 guests · 1 room");
  }
});

test("wide screens show the link row instead of the Menu button, on every page", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  for (const path of ["/", "/rooms/garden-cottage"]) {
    await page.goto(path);
    const header = page.locator("[data-site-header]:visible");
    await expect(header.getByRole("navigation", { name: "Main" })).toBeVisible();
    await expect(header.getByRole("button", { name: "Menu" })).toBeHidden();
  }
});
