# Move Development to the Hosted Supabase Project (No Docker) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build, run and test KovalamResort against the real hosted Supabase project `yieokmovncwfuglvhqha`, so Docker is no longer needed, and do it without leaking test data or secrets.

**Architecture:** The hosted project becomes the **dev / staging** database. All 12 migrations and the placeholder seed go there through the Supabase CLI (`db push --remote`). Booking emails go to a local Mailpit **binary** (no Docker). Auth emails are avoided in tests by creating sign-in links through the admin API. End-to-end tests mark everything they create and clean up after themselves. Production stays a separate, later project (Phase 7).

**Tech Stack:** Next.js 16.5, Supabase (hosted Postgres, Auth, Storage, pg_cron), Supabase CLI 3.6 (`link`, `db push --remote`, `test db --remote`), Vitest, Playwright, pgTAP, nodemailer, Mailpit (Homebrew binary).

**Spec:** the user's request of 2026-12-16 ("avoid Docker, build full-stack with the real Supabase project"), plus the findings below. The roadmap `docs/superpowers/plans/2026-12-12-kovalamresort-roadmap.md` stays the authority for phases.

## What I found (2026-12-16, read-only checks)

| Check | Result |
|---|---|
| `.env.local` | Points at `https://yieokmovncwfuglvhqha.supabase.co` with a publishable key. **`SUPABASE_SERVICE_ROLE_KEY` is empty.** SMTP still points at local Mailpit (`127.0.0.1:54325`). Changed 15 Dec 16:51. |
| Hosted project health | Auth answers 200, so the project is real and running. |
| Hosted tables | **None.** `profiles`, `role_permissions`, `cms_pages`, `room_types`, `bookings`, `payments` all answer 404 (`PGRST205`). No migration has ever been applied there. |
| Hosted auth settings | Sign-up **open**, email confirmation **on**. Local config has confirmation **off** (`enable_confirmations: false`), and the e2e tests expect that. |
| Access from this Mac | The connected Supabase account lists **0 projects** and is refused for `yieokmovncwfuglvhqha`. The project is in another Supabase account or org. The CLI is not linked (`supabase/.temp` is missing). |
| Docker-only parts of the code | Local Mailpit for booking emails and the e2e mail helper (`tests/e2e/helpers/mailpit.ts`, port 54324). `supabase test db` targets local by default. `create-admin` refuses remote unless `--allow-remote`. |
| Works unchanged on hosted | pg_cron (`expire-booking-holds`, every minute), the storage bucket, all 10 pgTAP files (each runs in `begin … rollback`), and the staged env changes (accept `sb_publishable_…` and `sb_secret_…` keys). |

## Why Docker is not strictly needed, and what it costs

- **Gained:** no Docker Desktop, one shared database the web app and you both use, real pg_cron and real email links, and closer to production.
- **Costs to manage:**
  1. Tests now write to a **real** database you also browse (the 2026-12-14 incident, when e2e republished the Home page). Task 6 makes tests mark and remove their data.
  2. `supabase db reset` no longer exists for you: a broken migration is fixed by a **new** migration, never by wiping.
  3. Free projects **pause after about 7 days without use**; open the dashboard to wake it.
  4. Auth emails from the hosted project use Supabase's built-in mailer (**about 2 an hour**) until own SMTP is set up (Task 4).
- **Rule kept from the roadmap:** this project is **dev / staging only**. Production gets its own project on the Pro plan (backups), with its own SMTP, in Phase 7. Never run e2e there.

## Global Constraints

- The secret key (`sb_secret_…` / service role) and the DB password live only in `.env.local` / the CLI keychain. Never in git, chat, logs or `NEXT_PUBLIC_*`.
- Every hosted schema change is a migration in `supabase/migrations/`, applied with `npx supabase db push --remote`. No edits in the dashboard SQL editor.
- Always `--dry-run` first and read its `Target:` line before a real push.
- No `db reset` against hosted. A mistake is fixed forward with a new migration.
- e2e only against a project whose ref is in `E2E_ALLOWED_PROJECT_REFS`; never against production.
- Local Docker stays possible (nothing is deleted); it just stops being required.

## Review Focus

- **e2e started while `.env.local` points at a production-like project.** The run must stop before any write (Task 6 test `refuses a project ref not in E2E_ALLOWED_PROJECT_REFS`).
- **An e2e run that crashes halfway** leaves data behind; the next run's setup and `npm run test:cleanup` must remove it (Task 6 test `cleanup removes rows tagged e2e- older than the run`).
- **The secret key accidentally named `NEXT_PUBLIC_…`.** Startup must refuse it (Task 1 test `refuses a secret key in a public variable`).
- **`db push` aimed at the wrong target.** The script must print and check the project ref first (Task 3 step "dry run").
- **A cron job running on the hosted DB while pgTAP tests run.** The tests are wrapped in transactions; the hold-expiry job must not break them (Task 5 runs the full pgTAP suite twice in a row).

---

### Task 0: Access (you do this; about 10 minutes)

- [ ] **Step 1:** Confirm in the Supabase dashboard that `yieokmovncwfuglvhqha` is a **dev / staging** project with nothing you need in it. Note its region.
- [ ] **Step 2:** Give this Mac access, by **one** of:
  - **CLI (recommended):** in this terminal type `! npx supabase login` and sign in with the account that owns the project. Then `! npx supabase link --project-ref yieokmovncwfuglvhqha` and enter the **database password** when asked. If you don't know it, reset it in Dashboard → Project Settings → Database.
  - **Or** connect the Supabase connector in Claude to that account, so I can read tables and logs.
- [ ] **Step 3:** Paste the project's **Secret key** (Dashboard → Project Settings → API Keys → `sb_secret_…`) into `SUPABASE_SERVICE_ROLE_KEY=` in `.env.local` yourself. Don't send it to me.
- [ ] **Step 4:** Tell me "access done". I check with `npx supabase projects list` and `npx supabase migration list --remote` (expected: 12 local, 0 remote).

### Task 1: Commit the key-name support that is already staged

**Files:** the 9 staged files (`.env.example`, `src/lib/env.ts`, `src/lib/env.server.ts`, `scripts/create-admin.mts`, `tests/e2e/admin-auth.spec.ts`, `tests/unit/env.test.ts`, …).

- [ ] **Step 1:** Read the staged diff in full and confirm it only adds the new key names (`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`) as alternatives. Stop and ask if it does more.
- [ ] **Step 2:** Add the failing test `refuses a secret key in a public variable` to `tests/unit/env.test.ts`. A `NEXT_PUBLIC_SUPABASE_ANON_KEY` starting `sb_secret_` (or a JWT whose role is `service_role`) must throw.
- [ ] **Step 3:** Run `npx vitest run tests/unit/env.test.ts`. Expected: that test FAILS.
- [ ] **Step 4:** Add the check in `parsePublicEnv`.
- [ ] **Step 5:** Run `npm run lint && npm run typecheck && npm test`. Expected: all pass (135 + 1).
- [ ] **Step 6:** Commit on a new branch `chore/hosted-supabase` (from `phase-5-payments`): `accept Supabase's new key names and refuse secret keys in public variables`.

### Task 2: Settings for the hosted project

**Files:** `.env.example`, `README.md`, `supabase/README.md`

- [ ] **Step 1:** In `.env.example`, document the hosted setup: `NEXT_PUBLIC_SUPABASE_URL=https://<ref>.supabase.co`, the publishable key, `SUPABASE_SERVICE_ROLE_KEY` or `SUPABASE_SECRET_KEY`, `SMTP_HOST=127.0.0.1` / `SMTP_PORT=1025` (Mailpit binary), and `E2E_ALLOWED_PROJECT_REFS=yieokmovncwfuglvhqha`.
- [ ] **Step 2:** Keep a copy of the local-Docker values as a commented block, so switching back is a copy-paste.
- [ ] **Step 3:** Rewrite the README "Run it" section for hosted: `brew install mailpit`, `mailpit &`, `npm run dev`. Docker becomes optional.
- [ ] **Step 4:** Commit `document the hosted Supabase setup; Docker optional`.

### Task 3: Put the schema and placeholder data on the hosted project

Needs your go-ahead at Step 2: it writes to the hosted database.

- [ ] **Step 1 (dry run):** `npx supabase db push --remote --dry-run --include-seed`. Expected: `Target:` names `yieokmovncwfuglvhqha`, and it lists the 12 migrations from `20261212000001_foundation.sql` to `20261216000002_payment_functions.sql`, plus `seed.sql`.
- [ ] **Step 2:** Show you that output and ask: "Apply these 12 migrations and the placeholder seed (3 room types, EP/CP plans, a year of prices, demo Home/About pages) to the hosted project?"
- [ ] **Step 3:** On yes: `npx supabase db push --remote --include-seed`. Expected: no error.
- [ ] **Step 4:** Verify: `npx supabase migration list --remote` shows 12 on both sides. The read-only check (`curl …/rest/v1/room_types?select=id&limit=1` with the publishable key) answers 200, not 404. In Dashboard → Integrations → Cron, `expire-booking-holds` exists and is active.
- [ ] **Step 5:** Create the staff logins on hosted: `npm run create-admin -- --allow-remote --email admin@kovalam.test --password '<new strong password>' --name 'Test admin' --role admin`, and the same for manager, editor and front_desk. **Don't reuse `Kovalam@123` on a hosted project.** You choose the passwords. I'll ask for them or you run the commands.

### Task 4: Auth settings and email on the hosted project

You do this in the dashboard. I check it afterwards with the read-only `auth/v1/settings` call.

- [ ] **Step 1:** Authentication → URL Configuration. Set Site URL to `http://localhost:3000`, and add the redirect URL `http://localhost:3000/auth/callback`. Later, also the staging domain.
- [ ] **Step 2:** **Decision for you: email confirmation on sign-up.**
  - **(a)** Turn **Confirm email off** on this dev project, matching local and today's tests. Simplest.
  - **(b)** Keep it on and set up own SMTP now (Brevo or Resend free tier). This is closer to production, but every test sign-up sends a real email.
  - I recommend **(a) for dev**, and (b) only on the production project in Phase 7.
- [ ] **Step 3:** Booking emails: the app's nodemailer sends to `SMTP_HOST`/`SMTP_PORT`. Locally that becomes the Mailpit binary (`brew install mailpit`, SMTP 1025, web 8025). Expected: a test booking's email shows at http://127.0.0.1:8025.

### Task 5: Database tests against hosted

**Files:** `package.json`, `tests/e2e/helpers/mailpit.ts`

- [ ] **Step 1:** Add the script `"test:db:remote": "supabase test db --remote"`. Keep `test:db` for local.
- [ ] **Step 2:** Enable `pgtap` once (each test file runs `create extension if not exists pgtap`, which needs the right; if refused, enable it in Dashboard → Database → Extensions).
- [ ] **Step 3:** Run `npm run test:db:remote` **twice in a row**. Expected: all pgTAP tests pass both times (331+ at Phase 4, plus Phase 5's), and the second run shows that nothing was left behind (each file is `begin … rollback`).
- [ ] **Step 4:** Make the Mailpit address configurable: `MAILPIT_URL` defaults to `http://127.0.0.1:8025` (binary) instead of the fixed `54324`.
- [ ] **Step 5:** Commit `run database tests against the hosted project; Mailpit address configurable`.

### Task 6: Make e2e safe on a shared real database

**Files:**
- Create: `tests/e2e/helpers/guard.ts`, `tests/e2e/global-setup.ts`, `scripts/test-cleanup.mts`
- Modify: `playwright.config.ts`, `tests/e2e/helpers/*` (test-data names), `tests/e2e/customer-auth.spec.ts`
- Test: `tests/unit/e2e-guard.test.ts`

**Interfaces:**
- `assertE2eTarget(url: string, allowed: string[]): void`: throws unless the URL's project ref is in `allowed` or the host is `127.0.0.1`/`localhost`.
- `npm run test:cleanup`: deletes rows whose name/email starts with `e2e-`. Emails use `@e2e.kovalam.test`. It covers bookings, holds, payments, guests, customers, test room types and test CMS pages. It republishes Home and About from the seed if a test changed them.

- [ ] **Step 1:** Write failing unit tests:
  - `refuses a project ref not in E2E_ALLOWED_PROJECT_REFS`
  - `allows localhost`
  - `cleanup removes rows tagged e2e- older than the run` (with a mocked admin client)
- [ ] **Step 2:** Run them. Expected: FAIL.
- [ ] **Step 3:** Implement the guard (global setup calls it first) and the cleanup script (service key, server only, refuses non-allowed refs). Playwright `globalSetup` runs cleanup before the run and `globalTeardown` runs it after.
- [ ] **Step 4:** Change test data names to the `e2e-` prefix. Replace customer sign-up email links: when confirmation is off (Task 4a), sign-up signs in directly. When on, use `auth.admin.generateLink` in the test instead of reading Supabase's email.
- [ ] **Step 5:** Tell you before the first full run (it writes to the site you browse), then run `npm run test:e2e`. Expected: all pass. Afterwards Home looks unchanged, and no `e2e-` room types show on `/rooms`.
- [ ] **Step 6:** Commit `e2e on a shared hosted database: target guard, tagged test data, cleanup`.

### Task 7: Full check from a clean checkout, then back to Phase 5

- [ ] **Step 1:** `npm run lint && npm run typecheck && npm test && npm run test:db:remote && npm run test:e2e && npm run build`. Expected: all pass.
- [ ] **Step 2:** Browse http://localhost:3000. Check `/rooms` (3 placeholder types), a booking up to "Waiting for payment" with the fake payment provider, and `/admin/login` with the new admin password.
- [ ] **Step 3:** Merge `chore/hosted-supabase` into `phase-5-payments` (your choice), then resume Phase 5 **Task 6** (staff payments and refunds; started earlier but not committed) and **Task 7** (Razorpay test mode).

---

## Decisions I need from you

1. **Is `yieokmovncwfuglvhqha` dev/staging (safe to fill with test data)?** The plan assumes yes.
2. **Access:** CLI login and link (recommended), or the Supabase connector, for the account that owns the project.
3. **Email confirmation on the dev project:** off (recommended) or on with own SMTP.
4. **Staff passwords for hosted** (not `Kovalam@123`). You pick them.

## Not in this plan

Production project setup, domain, own SMTP for production, backups (Phase 7). The OTA channel manager (Phase 6).
