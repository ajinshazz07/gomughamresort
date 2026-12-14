import { expect, test, type Page } from "@playwright/test";
import { createTestMedia } from "./helpers/media";
import { auditRows, createTestRoomType, shortId } from "./helpers/rooms";
import { loginAsStaff } from "./helpers/staff";

const typeCard = (page: Page, name: string) =>
  page.getByRole("list", { name: "Room types" }).getByRole("listitem").filter({ has: page.getByRole("heading", { name, exact: true }) });
const roomRow = (page: Page, number: string) =>
  page.getByRole("table", { name: "Physical rooms" }).getByRole("row").filter({ has: page.getByRole("cell", { name: number, exact: true }) });

async function addRoom(page: Page, type: string, number: string) {
  const form = page.getByRole("form", { name: "Add room" });
  await form.getByLabel("Room type").selectOption({ label: type });
  await form.getByLabel("Room number").fill(number);
  await form.getByLabel("Floor").fill("1");
  await form.getByRole("button", { name: "Add room" }).click();
}

test("a manager creates a room type with photos and adds its rooms", async ({ page }) => {
  const name = `Ocean Villa ${shortId()}`;
  await createTestMedia(`Villa photo ${name}`);
  const manager = await loginAsStaff(page, "manager");

  await page.goto("/admin/rooms");
  await page.getByRole("link", { name: "New room type" }).click();
  await expect(page).toHaveURL(/\/admin\/rooms\/types\/new$/);
  await page.getByLabel("Name").fill(name);
  await page.getByLabel("Description").fill("A villa by the sea.");
  await page.getByLabel("Adults").fill("2");
  await page.getByLabel("Children").fill("1");
  await page.getByLabel("Maximum guests").fill("4");
  await page.getByLabel("Amenities").fill("Sea view, AC");
  await page.getByRole("button", { name: "Choose images" }).click();
  await page.getByRole("button", { name: `Select Villa photo ${name}` }).click();
  await page.getByRole("button", { name: "Close library" }).click();
  await page.getByLabel("Show on the website").check();
  await page.getByRole("button", { name: "Create room type" }).click();
  await expect(page.getByText("Maximum guests must be between the adult limit and adults + children.")).toBeVisible();

  await page.getByLabel("Maximum guests").fill("3");
  await page.getByRole("button", { name: "Create room type" }).click();
  await expect(page).toHaveURL(/\/admin\/rooms$/);
  await expect(typeCard(page, name).getByText("Active")).toBeVisible();
  await expect(typeCard(page, name).getByText("Up to 3 guests")).toBeVisible();

  const n1 = `V${shortId()}`;
  const n2 = `V${shortId()}`;
  await addRoom(page, name, n1);
  await expect(roomRow(page, n1)).toBeVisible();
  await addRoom(page, name, n2);
  await expect(roomRow(page, n2)).toBeVisible();
  await expect(typeCard(page, name).getByText("2 rooms")).toBeVisible();

  await addRoom(page, name, n1);
  await expect(page.getByRole("form", { name: "Add room" }).getByText("Room number already exists.")).toBeVisible();

  const audit = await auditRows("room_type.created", manager.id);
  expect(audit).toHaveLength(1);

  // edit: the saved fields and photo survive a reload
  await typeCard(page, name).getByRole("link", { name: "Edit" }).click();
  await expect(page.getByRole("textbox", { name: "Amenities" })).toHaveValue("Sea view, AC");
  await expect(page.getByRole("list", { name: "Photos: chosen" }).getByRole("img", { name: `Villa photo ${name}` })).toBeVisible();
  await page.getByRole("textbox", { name: "Description" }).fill("A bigger villa by the sea.");
  await page.getByRole("button", { name: "Save room type" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved." })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("textbox", { name: "Description" })).toHaveValue("A bigger villa by the sea.");
  const updated = await auditRows("room_type.updated", manager.id);
  expect(updated).toHaveLength(1);
  expect((updated[0].metadata as { fields: string[] }).fields).toEqual(["description"]);
});

test("front desk can only change a room's housekeeping status", async ({ page }) => {
  const rt = await createTestRoomType({ rooms: 1 });
  await loginAsStaff(page, "front_desk");
  await page.goto("/admin/rooms");
  const row = roomRow(page, rt.roomNumbers[0]);
  await expect(row).toBeVisible();
  await row.getByLabel(`Status for room ${rt.roomNumbers[0]}`).selectOption("dirty");
  await expect(row.getByText("Saved")).toBeVisible();
  await page.reload();
  await expect(roomRow(page, rt.roomNumbers[0]).getByLabel(`Status for room ${rt.roomNumbers[0]}`)).toHaveValue("dirty");
  await expect(roomRow(page, rt.roomNumbers[0]).getByRole("option", { name: "Retired" })).toHaveCount(0);

  await expect(page.getByRole("link", { name: "New room type" })).toHaveCount(0);
  await expect(page.getByRole("form", { name: "Add room" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Edit" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Edit" })).toHaveCount(0);
});

test("an editor sees rooms read-only and has no rates or inventory", async ({ page }) => {
  const rt = await createTestRoomType({ rooms: 1 });
  await loginAsStaff(page, "editor");
  const nav = page.getByRole("navigation", { name: "Admin" });
  await expect(nav.getByRole("link", { name: "Rooms" })).toBeVisible();
  await expect(nav.getByText("Rates")).toHaveCount(0);
  await expect(nav.getByText("Inventory")).toHaveCount(0);

  await nav.getByRole("link", { name: "Rooms" }).click();
  await expect(roomRow(page, rt.roomNumbers[0])).toBeVisible();
  await expect(roomRow(page, rt.roomNumbers[0]).getByRole("combobox")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "New room type" })).toHaveCount(0);

  await page.goto(`/admin/rooms/types/${rt.id}`);
  await expect(page).toHaveURL(/\/admin\/dashboard\?error=forbidden$/);
});

test("a manager can retire a room, which lowers its type's count", async ({ page }) => {
  const rt = await createTestRoomType({ rooms: 2 });
  await loginAsStaff(page, "manager");
  await page.goto("/admin/rooms");
  const label = `Status for room ${rt.roomNumbers[0]}`;
  await roomRow(page, rt.roomNumbers[0]).getByLabel(label).selectOption("retired");
  await expect(roomRow(page, rt.roomNumbers[0]).getByText("Saved")).toBeVisible();
  await expect(typeCard(page, rt.name).getByText("1 room", { exact: true })).toBeVisible();
});

test("the rooms page fits a phone screen (the table scrolls inside its own box)", async ({ page }) => {
  await createTestRoomType({ rooms: 1 });
  await page.setViewportSize({ width: 390, height: 844 });
  await loginAsStaff(page, "manager");
  await page.goto("/admin/rooms");
  await expect(page.getByRole("table", { name: "Physical rooms" })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBe(0);
});
