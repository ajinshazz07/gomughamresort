import { expect, test } from "@playwright/test";
import { latestEmailFor } from "./helpers/mailpit";
import { loginAsStaff } from "./helpers/staff";

test("on a wide screen the header shows every section link in one row", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const nav = page.getByRole("banner").getByRole("navigation", { name: "Main" });
  for (const name of ["Home", "About", "Accommodation", "Experiences", "Dining", "Wellness", "Gallery", "Resort policy", "Contact"]) {
    await expect(nav.getByRole("link", { name })).toBeVisible();
  }
  await nav.getByRole("link", { name: "Contact" }).click();
  await expect(page).toHaveURL(/#contact$/);
});

test("the header turns solid once the page scrolls", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const header = page.getByRole("banner");
  await expect(header).not.toHaveAttribute("data-scrolled", "");
  await page.evaluate(() => window.scrollTo(0, 600));
  await expect(header).toHaveAttribute("data-scrolled", "");
});

test("an enquiry is saved, emailed to the guest and handled by front desk", async ({ page, browser }) => {
  const tag = Date.now();
  const email = `enquiry.${tag}@example.com`;
  const phone = `+91 9${String(tag).slice(-9)}`;
  await page.goto("/#contact");
  const form = page.getByRole("form", { name: "Send us an enquiry" });
  await form.getByLabel("Your name").fill(`Enquirer ${tag}`);
  await form.getByLabel("Phone").fill(phone);
  await form.getByLabel(/^Email/).fill(email);
  await form.getByLabel("Message").fill("Is a garden cottage free in March?");
  await form.getByRole("button", { name: "Send enquiry" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Thank you" })).toBeVisible();
  await expect(form.getByLabel("Your name")).toHaveValue("");

  const mail = await latestEmailFor(email);
  expect(mail.subject).toContain("We received your enquiry");

  const staffContext = await browser.newContext();
  const staffPage = await staffContext.newPage();
  await loginAsStaff(staffPage, "front_desk");
  await staffPage.goto("/admin/enquiries");
  const item = staffPage.getByRole("listitem").filter({ hasText: `Enquirer ${tag}` });
  await expect(item).toContainText("New");
  await item.getByRole("button", { name: "Mark handled" }).click();
  await expect(item).toContainText("Handled");
  await staffContext.close();
});

test("the form explains missing fields before sending", async ({ page }) => {
  await page.goto("/#contact");
  const form = page.getByRole("form", { name: "Send us an enquiry" });
  await form.getByRole("button", { name: "Send enquiry" }).click();
  await expect(form.getByText("Enter your name.")).toBeVisible();
  await expect(form.getByText("Enter a valid phone number.")).toBeVisible();
  await expect(form.getByText("Write a short message.")).toBeVisible();
});
