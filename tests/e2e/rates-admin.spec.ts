import { expect, test, type Page } from "@playwright/test";
import { auditRows, createTestRoomType, resortDate } from "./helpers/rooms";
import { loginAsStaff } from "./helpers/staff";

/** The first Monday of the month after next, so 14 days from it stay inside one month. */
function firstMondayOfMonthAfterNext(): string {
  const [y, m] = resortDate().split("-").map(Number);
  const d = new Date(Date.UTC(y, m + 1, 1));
  while (d.getUTCDay() !== 1) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}
const plus = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
const dayLabel = (date: string) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short", year: "numeric" })
    .format(new Date(`${date}T00:00:00Z`)).replaceAll(",", "");
const day = (page: Page, date: string) => page.getByRole("listitem", { name: dayLabel(date), exact: true });

async function applyBulk(page: Page, opts: { from: string; to: string; days?: string[]; price?: string; minStay?: string; stopSell?: string }) {
  const form = page.getByRole("form", { name: "Change rates" });
  await form.getByLabel("From", { exact: true }).fill(opts.from);
  await form.getByLabel("To", { exact: true }).fill(opts.to);
  for (const name of ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]) {
    await form.getByRole("checkbox", { name }).setChecked(!opts.days || opts.days.includes(name));
  }
  await form.getByLabel("Price (₹)").fill(opts.price ?? "");
  await form.getByLabel("Min stay (nights)").fill(opts.minStay ?? "");
  await form.getByLabel("Stop sell").selectOption(opts.stopSell ?? "unchanged");
  return form;
}

test("a manager sets weekday and weekend prices, closures and min stay", async ({ page }) => {
  const rt = await createTestRoomType({ rateDays: 0 });
  const manager = await loginAsStaff(page, "manager");
  const mon = firstMondayOfMonthAfterNext();
  await page.goto(`/admin/rates?plan=${rt.ratePlanId}&month=${mon.slice(0, 7)}`);
  await expect(day(page, plus(mon, 2)).getByText("No rate")).toBeVisible();

  let form = await applyBulk(page, { from: mon, to: plus(mon, 13), price: "6500" });
  await expect(form.getByRole("button", { name: "Apply to 14 days" })).toBeVisible();
  await form.getByRole("button", { name: "Apply to 14 days" }).click();
  await expect(form.getByRole("status").filter({ hasText: "Updated 14 days." })).toBeVisible();

  form = await applyBulk(page, { from: mon, to: plus(mon, 13), days: ["Fri", "Sat"], price: "7,500" });
  await expect(form.getByRole("button", { name: "Apply to 4 days" })).toBeVisible();
  await form.getByRole("button", { name: "Apply to 4 days" }).click();
  await expect(form.getByRole("status").filter({ hasText: "Updated 4 days." })).toBeVisible();

  await expect(day(page, plus(mon, 2)).getByText("₹6,500")).toBeVisible(); // Wednesday
  await expect(day(page, plus(mon, 4)).getByText("₹7,500")).toBeVisible(); // Friday

  form = await applyBulk(page, { from: plus(mon, 3), to: plus(mon, 3), stopSell: "yes" });
  await form.getByRole("button", { name: "Apply to 1 day" }).click();
  await expect(day(page, plus(mon, 3)).getByText("Closed")).toBeVisible();
  await expect(day(page, plus(mon, 3)).getByText("₹6,500")).toBeVisible();

  form = await applyBulk(page, { from: plus(mon, 1), to: plus(mon, 1), minStay: "2" });
  await form.getByRole("button", { name: "Apply to 1 day" }).click();
  await expect(day(page, plus(mon, 1)).getByText("Min 2")).toBeVisible();

  expect(await auditRows("rates.bulk_updated", manager.id)).toHaveLength(4);

  // removing a day's rate makes it unsellable
  form = await applyBulk(page, { from: plus(mon, 6), to: plus(mon, 6) });
  page.once("dialog", (d) => d.accept());
  await form.getByRole("button", { name: "Remove rates" }).click();
  await expect(day(page, plus(mon, 6)).getByText("No rate")).toBeVisible();
  expect(await auditRows("rates.cleared", manager.id)).toHaveLength(1);
});

test("bad bulk input is explained", async ({ page }) => {
  const rt = await createTestRoomType({ rateDays: 0 });
  await loginAsStaff(page, "manager");
  const mon = firstMondayOfMonthAfterNext();
  await page.goto(`/admin/rates?plan=${rt.ratePlanId}&month=${mon.slice(0, 7)}`);

  let form = await applyBulk(page, { from: mon, to: plus(mon, 1), price: "abc" });
  await form.getByRole("button", { name: /^Apply/ }).click();
  await expect(form.getByText("Enter a price in rupees, like 6500.")).toBeVisible();

  form = await applyBulk(page, { from: plus(mon, 5), to: mon, price: "6500" });
  await form.getByRole("button", { name: /^Apply/ }).click();
  await expect(form.getByText("The end date must be on or after the start date.")).toBeVisible();
});

test("a manager adds and edits a rate plan", async ({ page }) => {
  const rt = await createTestRoomType({ rateDays: 0 });
  const manager = await loginAsStaff(page, "manager");
  await page.goto(`/admin/rates?plan=${rt.ratePlanId}`);
  const add = page.getByRole("form", { name: "Add rate plan" });
  await add.getByLabel("Room type").selectOption({ label: rt.name });
  await add.getByLabel("Name").fill("Breakfast included");
  await add.getByLabel("Meal plan").selectOption("breakfast");
  await add.getByLabel("Cancellation policy").fill("Free cancellation up to 3 days before arrival.");
  await add.getByRole("button", { name: "Add rate plan" }).click();
  const plans = page.getByRole("navigation", { name: "Rate plans" });
  await expect(plans.getByRole("link", { name: `${rt.name} — Breakfast included` })).toBeVisible();
  expect(await auditRows("rate_plan.created", manager.id)).toHaveLength(1);

  await page.getByRole("button", { name: "Edit plan" }).click();
  const edit = page.getByRole("form", { name: "Edit rate plan" });
  await edit.getByLabel("Name").fill("Room only (flexible)");
  await edit.getByRole("button", { name: "Save plan" }).click();
  await expect(plans.getByRole("link", { name: `${rt.name} — Room only (flexible)` })).toBeVisible();
  expect(await auditRows("rate_plan.updated", manager.id)).toHaveLength(1);
});

test("front desk sees rates read-only; an editor cannot open rates", async ({ page, browser }) => {
  const rt = await createTestRoomType({ rateFrom: 0, rateDays: 3, priceMinor: 650000 });
  await loginAsStaff(page, "front_desk");
  await page.goto(`/admin/rates?plan=${rt.ratePlanId}&month=${resortDate(1).slice(0, 7)}`);
  await expect(day(page, resortDate(1)).getByText("₹6,500")).toBeVisible();
  await expect(page.getByRole("form", { name: "Change rates" })).toHaveCount(0);
  await expect(page.getByRole("form", { name: "Add rate plan" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Edit plan" })).toHaveCount(0);

  const editorPage = await browser.newPage();
  await loginAsStaff(editorPage, "editor");
  await editorPage.goto("/admin/rates");
  await expect(editorPage).toHaveURL(/\/admin\/dashboard\?error=forbidden$/);
  await editorPage.close();
});

test("RF#5: switching a plan off removes it from the public room page; its room type cannot be changed", async ({ page, browser }) => {
  const rt = await createTestRoomType({ rateDays: 3 });
  const visitor = await browser.newPage();
  await visitor.goto(`/rooms/${rt.slug}`);
  await expect(visitor.getByText("Room only", { exact: true })).toBeVisible(); // fills the page cache

  await loginAsStaff(page, "manager");
  await page.goto(`/admin/rates?plan=${rt.ratePlanId}`);
  await page.getByRole("button", { name: "Edit plan" }).click();
  const form = page.getByRole("form", { name: "Edit rate plan" });
  await expect(form.getByLabel("Room type")).toBeDisabled();
  await form.getByLabel("Bookable (shown to guests)").uncheck();
  await form.getByRole("button", { name: "Save plan" }).click();
  await expect(page.getByRole("button", { name: "Edit plan" })).toBeVisible();

  await visitor.reload();
  await expect(visitor.getByRole("heading", { level: 1, name: rt.name })).toBeVisible();
  await expect(visitor.getByText("Room only", { exact: true })).toHaveCount(0);
  await visitor.close();
});
