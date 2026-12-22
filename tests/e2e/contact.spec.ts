import { expect, test } from "@playwright/test";
import { latestEmailFor } from "./helpers/mailpit";
import { refreshPublicCms } from "./helpers/cms";
import { loginAsStaff } from "./helpers/staff";
import { serviceClient } from "./helpers/supabase-admin";

test("on a wide screen the header shows every section link in one row", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.mouse.move(720, 450);
  await page.mouse.wheel(0, 700); // the row of links appears once the page scrolls
  const nav = page.getByRole("banner").getByRole("navigation", { name: "Main" });
  for (const name of ["Home", "About", "Accommodation", "Experiences", "Dining", "Occasions", "Gallery", "Resort policy", "Contact"]) {
    await expect(nav.getByRole("link", { name })).toBeVisible();
  }
  await expect(nav.getByRole("link", { name: "Wellness" })).toHaveCount(0);
  const occasions = page.locator("#occasions");
  await expect(occasions.getByRole("heading", { level: 3 })).toHaveText(["Corporate Offsite", "Weddings & Celebrations", "Events and Experiences", "Gift Card"]);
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

test("Send enquiry opens WhatsApp with the entered details already typed in", async ({ page, context }) => {
  const tag = Date.now();
  const setWhatsapp = async (value: string) => {
    await serviceClient().from("site_settings").update({ setting_value: value }).eq("setting_key", "whatsapp");
    await refreshPublicCms();
  };
  await setWhatsapp("+91 98765 43210");
  try {
    await context.route("https://wa.me/**", (route) => route.fulfill({ status: 200, contentType: "text/html", body: "<p>chat</p>" }));
    await page.goto("/#contact");
    const form = page.getByRole("form", { name: "Send us an enquiry" });
    await form.getByLabel("Your name").fill(`Chat Guest ${tag}`);
    await form.getByLabel("Phone").fill(`+91 9${String(tag).slice(-9)}`);
    await form.getByLabel("Guests (optional)").fill("3");
    await form.getByLabel("Message").fill("Do you have a cottage free in March?");

    const popupPromise = page.waitForEvent("popup");
    await form.getByRole("button", { name: "Send enquiry on WhatsApp" }).click();
    const popup = await popupPromise;
    await popup.waitForURL(/^https:\/\/wa\.me\/919876543210\?text=/);
    const text = new URL(popup.url()).searchParams.get("text") ?? "";
    expect(text).toContain(`Name: Chat Guest ${tag}`);
    expect(text).toContain("Guests: 3");
    expect(text).toContain("Do you have a cottage free in March?");
    await expect(page.getByRole("status").filter({ hasText: "WhatsApp" })).toBeVisible();
  } finally {
    await setWhatsapp("");
  }
});

test("a form with missing fields does not leave an empty WhatsApp tab open", async ({ page, context }) => {
  await serviceClient().from("site_settings").update({ setting_value: "+91 98765 43210" }).eq("setting_key", "whatsapp");
  await refreshPublicCms();
  try {
    await page.goto("/#contact");
    const form = page.getByRole("form", { name: "Send us an enquiry" });
    await form.getByRole("button", { name: "Send enquiry on WhatsApp" }).click();
    await expect(form.getByText("Enter your name.")).toBeVisible();
    await expect.poll(() => context.pages().length).toBe(1);
  } finally {
    await serviceClient().from("site_settings").update({ setting_value: "" }).eq("setting_key", "whatsapp");
    await refreshPublicCms();
  }
});
