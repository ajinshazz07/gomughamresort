import { expect, test } from "@playwright/test";
import { serviceClient } from "./helpers/supabase-admin";

const PAGES = [
  ["Corporate Offsite", "corporate-offsites"],
  ["Weddings & Celebrations", "wedding-celebrations"],
  ["Events and Experiences", "events-and-experiences"],
  ["Gift Card", "gift-card"],
] as const;

test("each occasion card on the home page opens its own page with a form", async ({ page }) => {
  for (const [name, slug] of PAGES) {
    await page.goto("/");
    await page.locator("#occasions").getByRole("link", { name }).click();
    await expect(page).toHaveURL(new RegExp(`/occasions/${slug}$`));
    await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
    await expect(page.getByRole("form", { name: `${name} enquiry` })).toBeVisible();
  }
});

test("an empty form shows what is required; a filled one reaches the enquiries", async ({ page }) => {
  const phone = `98${Date.now().toString().slice(-8)}`;
  await page.goto("/occasions/gift-card");
  const form = page.getByRole("form", { name: "Gift Card enquiry" });
  await expect(form.locator("label", { hasText: "Gift amount" })).toContainText("*");
  await form.getByRole("button", { name: "Request gift card" }).click();
  await expect(form.getByText("Fill in this field.").first()).toBeVisible();

  await form.getByLabel("Gift amount (₹)").fill("5000");
  await form.getByLabel("Receiver's name").fill("Meera");
  await form.getByLabel("Your name").fill("Gift Sender");
  await form.getByLabel("Your phone").fill(phone);
  await form.getByLabel("Your email").fill("sender@example.test");
  await form.getByRole("button", { name: "Request gift card" }).click();
  await expect(page.getByText("Thank you. We have your message")).toBeVisible();

  const { data } = await serviceClient().from("enquiries").select("name, message").eq("phone", phone).single();
  expect(data?.name).toBe("Gift Sender");
  expect(data?.message).toContain("Gift amount (₹): 5000");
  expect(data?.message).toContain("Receiver's name: Meera");
});

test("an unknown occasion is not found", async ({ page }) => {
  const res = await page.goto("/occasions/nothing");
  expect(res?.status()).toBe(404);
});
