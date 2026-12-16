import { defineConfig, devices } from "@playwright/test";
import { config } from "dotenv";

// E2e tests create hundreds of rooms, bookings and users, so they run against the local Docker database only.
// `.env.docker.local` (if present) wins over `.env.local`, which may point at the hosted project.
config({ path: ".env.docker.local", override: true, quiet: true });
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
if (!/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/?$/.test(supabaseUrl)) {
  throw new Error(
    `E2e tests only run against the local Supabase (npx supabase start), not ${supabaseUrl || "an unset URL"}. ` +
      "Create .env.docker.local with the local settings.",
  );
}

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: "list",
  use: {
    baseURL: "http://localhost:3000",
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "npm run dev",
    url: "http://localhost:3000",
    // Never reuse a running dev server: it may be connected to the hosted project. Stop it before e2e.
    reuseExistingServer: false,
    timeout: 120_000,
    // E2e pays with the fake provider (refused in production); its secrets are paymentEnv's defaults.
    env: { PAYMENT_PROVIDER: "fake", NEXT_PUBLIC_SUPABASE_URL: supabaseUrl },
  },
});
