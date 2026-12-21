import { expect, test, type Page } from "@playwright/test";
import { latestLinkFor } from "./helpers/mailpit";

const password = "Kovalam-test-1";

async function register(page: Page, email: string) {
  await page.goto("/register");
  await page.getByLabel("Full name").fill("Test Guest");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByLabel("Confirm password").fill(password);
  await page.getByRole("button", { name: "Create account" }).click();
}

async function login(page: Page, email: string, pwd: string, next?: string) {
  await page.goto(next ? `/login?next=${encodeURIComponent(next)}` : "/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(pwd);
  await page.getByRole("button", { name: "Log in" }).click();
}

test("customer can register, sign out and log back in", async ({ page }) => {
  const email = `cust+${Date.now()}@example.test`;

  await register(page, email);
  await expect(page).toHaveURL(/\/my-bookings$/);
  await expect(page.getByText("You have no bookings yet.")).toBeVisible();
  await expect(page.getByText("Signed in as Test Guest")).toBeVisible();

  await page.getByRole("main").getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goto("/my-bookings");
  await expect(page).toHaveURL(/\/login\?next=/);

  await login(page, email, "wrong-password-1");
  await expect(page.getByText("Incorrect email or password.")).toBeVisible();

  await login(page, email, password, "/my-bookings");
  await expect(page).toHaveURL(/\/my-bookings$/);
});

test("login ignores an off-site next parameter", async ({ page }) => {
  const email = `cust+${Date.now()}-n@example.test`;
  await register(page, email);
  await page.getByRole("main").getByRole("button", { name: "Sign out" }).click();

  await login(page, email, password, "//evil.example");
  await expect(page).toHaveURL("http://localhost:3000/");
});

test("registering an email twice shows a clear error", async ({ page }) => {
  const email = `cust+${Date.now()}-d@example.test`;
  await register(page, email);
  await page.getByRole("main").getByRole("button", { name: "Sign out" }).click();

  await register(page, email);
  await expect(page.getByText("An account with this email already exists.")).toBeVisible();
});

test("register form shows field errors before submitting", async ({ page }) => {
  await page.goto("/register");
  await page.getByLabel("Full name").fill("Test Guest");
  await page.getByLabel("Email").fill("guest@example.test");
  await page.getByLabel("Password", { exact: true }).fill("longenough1");
  await page.getByLabel("Confirm password").fill("different11");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("Passwords do not match.")).toBeVisible();
  await expect(page).toHaveURL(/\/register$/);
});

test("forgot password always shows the same message", async ({ page }) => {
  await page.goto("/forgot-password");
  await page.getByLabel("Email").fill(`nobody+${Date.now()}@example.test`);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByText("If an account exists for that email, we've sent a reset link.")).toBeVisible();
});

test("password reset link lets the customer set a new password", async ({ page }) => {
  const email = `cust+${Date.now()}-r@example.test`;
  const newPassword = "Kovalam-new-2";
  await register(page, email);
  await page.getByRole("main").getByRole("button", { name: "Sign out" }).click();

  await page.goto("/forgot-password");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByText("If an account exists for that email, we've sent a reset link.")).toBeVisible();

  await page.goto(await latestLinkFor(email));
  await expect(page).toHaveURL(/\/reset-password$/);
  await page.getByLabel("New password", { exact: true }).fill(newPassword);
  await page.getByLabel("Confirm new password").fill(newPassword);
  await page.getByRole("button", { name: "Set new password" }).click();
  await expect(page).toHaveURL(/\/my-bookings$/);

  await page.getByRole("main").getByRole("button", { name: "Sign out" }).click();
  await login(page, email, password);
  await expect(page.getByText("Incorrect email or password.")).toBeVisible();
  await login(page, email, newPassword);
  await expect(page).toHaveURL(/localhost:3000\/$/);
});

test("an invalid email link goes back to login with a message", async ({ page }) => {
  await page.goto("/auth/callback?code=not-a-real-code");
  await expect(page).toHaveURL(/\/login\?error=link$/);
  await expect(page.getByText("That link is invalid or has expired. Please try again.")).toBeVisible();
});

test("My bookings has the site header and footer and uses the site font", async ({ page }) => {
  await register(page, `cust+${Date.now()}-h@example.test`);
  await expect(page).toHaveURL(/\/my-bookings$/);
  await expect(page.getByText("You have no bookings yet.")).toBeVisible();

  await expect(page.getByRole("banner").getByRole("link", { name: "Book a stay", exact: true })).toBeVisible();
  await expect(page.getByRole("banner").getByRole("navigation", { name: "Main" })).toBeVisible();
  await expect(page.getByRole("contentinfo")).toBeVisible();
  await expect(page.getByRole("main")).toHaveCount(1);
  expect(await page.evaluate(() => getComputedStyle(document.querySelector("main")!).fontFamily)).toMatch(/manrope/i);
});

test("the menu shows Login when signed out and My bookings + Sign out when signed in", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 800 });
  const openMenu = async () => {
    await page.waitForLoadState("networkidle");
    await page.getByRole("banner").getByRole("button", { name: "Menu" }).click();
    return page.getByRole("dialog", { name: "Menu" });
  };

  await page.goto("/");
  let menu = await openMenu();
  await expect(menu.getByRole("link", { name: "Login", exact: true })).toBeVisible();
  await expect(menu.getByRole("button", { name: "Sign out" })).toHaveCount(0);

  await register(page, `cust+${Date.now()}-hd@example.test`);
  await expect(page).toHaveURL(/\/my-bookings$/);
  menu = await openMenu();
  await expect(menu.getByRole("link", { name: "My bookings", exact: true })).toBeVisible();
  await expect(menu.getByRole("button", { name: "Sign out" })).toBeVisible();
  await expect(menu.getByRole("link", { name: "Login", exact: true })).toHaveCount(0);
});

test("the profile page is for signed-in customers and shows their details read-only", async ({ page }) => {
  await page.goto("/account");
  await expect(page).toHaveURL(/\/login\?next=%2Faccount$/);

  const email = `cust+${Date.now()}-pf@example.test`;
  await register(page, email);
  await expect(page).toHaveURL(/\/my-bookings$/);
  await page.getByRole("link", { name: "My profile" }).click();
  await expect(page).toHaveURL(/\/account$/);
  await expect(page.getByRole("heading", { name: "My profile", level: 1 })).toBeVisible();
  const details = page.getByRole("list", { name: "Your profile" }).or(page.locator('dl[aria-label="Your profile"]'));
  await expect(details).toContainText("Test Guest");
  await expect(details).toContainText(email);
  await expect(page.getByRole("textbox")).toHaveCount(0);
});
