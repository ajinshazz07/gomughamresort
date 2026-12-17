# KovalamResort Roadmap (Phases 0–7)

**Spec:** `/Users/ajinsha/Downloads/KovalamResort_Full_System_Design.pdf` (8 pages; it starts mid-section 5 "CMS", sections 1–4 are not in the file)

**Final architecture (from spec):** Next.js + React + TypeScript frontend. Next.js route handlers and server services + Supabase backend. PostgreSQL database. Supabase Auth with customer/admin roles and RLS. CMS from structured content tables + Supabase Storage. Booking engine with transactional inventory holds and server-side pricing. Razorpay with server-side verification. OTA through one channel manager behind an adapter.

Each phase gets its **own detailed plan** in this folder, written when the phase before it is merged. Only Phase 1 is detailed now: `2026-12-12-kovalamresort-phase1-foundation.md`.

**Roles and permissions:** `docs/architecture/roles-and-permissions.md` is part of the spec. Every migration follows its table access matrix (§5), and every phase adds its tables' rows there first.

## How every phase is built (the build process)

Each phase goes through the same eight steps. A phase is not started until the one before it passes its gate.

1. **Inputs check.** Owner answers needed for this phase are in (see Phase 0). Anything missing is written as an assumption at the top of the phase plan.
2. **Permissions first.** Add the phase's tables, permission codes and RLS rows to `roles-and-permissions.md` (§3, §5), and new audited actions (§8).
3. **Detailed plan.** Write `docs/superpowers/plans/<date>-kovalamresort-phase<N>-<name>.md` with tasks, interfaces and tests. The user reviews it before coding.
4. **Branch.** `git checkout -b phase-<N>-<name>` from `main`.
5. **Database first.** Migration file(s) in `supabase/migrations/`, then pgTAP tests in `supabase/tests/database/` covering §9 of the permissions file, then `supabase db reset && npm run test:db`, then regenerate `src/types/database.ts`.
6. **Services, then routes, then UI.** Business rules in `src/services/**` with Vitest tests; route handlers and server actions call services and check permissions; pages stay thin. Playwright tests for the user-facing flows.
7. **Gate.** All of these pass from a clean reset: `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:db`, `npm run test:e2e`, `npm run build`, plus the phase's acceptance test below. One whole-branch code review.
8. **Merge and deploy to staging.** Merge to `main`; `supabase db push` to the hosted (free) project; deploy; run the acceptance test on staging; update the project memory with what is done.

## Environments

| Environment | Database | Used for |
|---|---|---|
| Local | Supabase CLI in Docker (`npx supabase start`) | All development and tests |
| Staging | Hosted Supabase **free** project | Checking each merged phase online; sandbox Razorpay and OTA keys |
| Production | Hosted Supabase **Pro** project (backups, no pausing) + own email service (SMTP) | Real guests; created in Phase 7 |

## Phase 0 — Confirm requirements (blocks Phases 3–6, not Phase 1)

The resort owner signs off on these (spec §14):

| Decision | Assumed until answered |
|---|---|
| Single resort or multiple properties | Single resort (spec's recommended first release); `resorts` table kept so multi-property is possible later |
| Room count and categories | Unknown; seed data uses placeholders |
| Pay full, deposit, or pay at property | Pay full online |
| Cancellation and refund policy | Unknown; needed before Phase 4 |
| Which OTA channels; existing channel manager | Unknown; needed before Phase 6 |
| Staff / front-desk roles | Roles `customer`, `front_desk`, `editor`, `manager`, `admin` with the permission matrix in `docs/architecture/roles-and-permissions.md` (built in Phase 1) |
| Tax, currency, pricing rules | INR, amounts in paise (integer), timezone Asia/Kolkata |

**Acceptance:** owner signs off on scope and policies.

## Phase 1 — Foundation (detailed plan written)

Next.js app, design system (shadcn/ui), local + hosted Supabase, environments, migrations, customer login, admin login, role checks, RLS.
Tables: `profiles`, `resorts`, `admin_audit_logs`.
**Acceptance:** customer and admin login work; RLS blocks unauthorised access.

## Phase 2 — Public CMS ✅ built 2026-12-13 (plan: `2026-12-13-kovalamresort-phase2-cms.md`)

> **As built:** tables `cms_pages` (draft fields + frozen `published_content` snapshot), `cms_sections`, `media_library`, `facilities`, `site_settings`; bucket `media`. Section types `hero, text, image, gallery, faq, cta, facilities`. Banners are hero sections, FAQs are faq sections. **Moved:** `room_cards` section → Phase 3 (needs room types); `offers`, `blogs`, `testimonials` → after launch. Admin uses server actions, not `/api/admin/cms/*` routes. The original plan follows.


- Tables: `cms_pages`, `cms_sections`, `media_library`, `banners`, `facilities`, `offers`, `blogs`, `faqs`, `testimonials`, `site_settings`. Every content table has `status` (`draft|published`) + `published_at`.
- Section types (no free page builder): `hero`, `text`, `image`, `room_cards`, `gallery`, `faq`, `cta`; `content_json` validated by a Zod schema per type.
- Draft → preview → publish flow; public pages read only `status='published'`.
- SEO fields per page: slug, title, meta description, canonical URL, OG image, index/no-index.
- Storage bucket `media`; DB stores bucket/path/metadata.
- Service: `src/services/cms/cms.service.ts`. API: `/api/admin/cms/pages` GET/POST/PATCH (admin + editor).
- Website pages under `src/app/(website)/`.
**Acceptance:** admin publishes a change and the website shows it without a code change; drafts never show publicly; media replace/remove doesn't break pages.

## Phase 3 — PMS basics ✅ built 2026-12-14 (plan: `2026-12-14-kovalamresort-phase3-pms.md`)

> **As built:** tables `room_types`, `room_type_images`, `rooms`, `rate_plans`, `daily_rates`, `daily_inventory`, `booking_sources`, `private.rate_limits`. Availability and prices are calculated by Postgres functions (`search_availability`, `inventory_calendar`); the "booked" term is `private.booked_rooms`, which returns 0 until Phase 4 replaces it with booking nights and holds. A date with no inventory row uses the number of non-retired physical rooms; a date with no price cannot be sold. GST per night (placeholder: 5% ≤ ₹7,500, else 18%). Admin uses server actions, not `/api/admin/rooms` or `/api/admin/inventory` routes; `GET /api/availability` is built and rate-limited. The `room_cards` CMS section moved here from Phase 2. Room types, counts and prices are placeholders until the owner answers (Phase 0). The original plan follows.


- Tables: `room_types`, `rooms`, `rate_plans`, `daily_rates` (`price_minor` integer, `min_stay`, `closed_to_arrival`, `stop_sell`), `daily_inventory` (`total_rooms`, `out_of_order`, `manual_adjustment`), `booking_sources`.
- No stored "available_rooms" number: availability is calculated (spec §7 formula).
- Services: `inventory.service.ts`, `pricing.service.ts`, `availability.service.ts`. API: `/api/admin/rooms` POST/PATCH, `/api/admin/inventory` PATCH, `/api/availability` GET.
- Admin screens: rooms, rates, inventory calendar, guests. Audit log on every rate/inventory change.
**Acceptance:** admin sets rates/closures and sees accurate availability across multi-night stays, closures and out-of-order rooms.

## Phase 4 — Booking engine

> **As built:** tables `bookings` (reference `KR-XXXXXX`, snapshots of room type, plan and price), `booking_nights` (price and GST per night), `booking_guests`, `booking_rooms`, `inventory_holds` (one per booking). Bookings are written only by `security definer` functions: `create_booking_hold`, `complete_booking`, `cancel_booking`, `confirm_booking`, `assign_booking_rooms`, `check_in_booking`, `check_out_booking`, `staff_create_booking`. Instead of row locks on `daily_inventory` (most dates have no row), each night is locked with a transaction advisory lock in date order and availability is checked again under the lock. A hold stops counting the moment it expires; the `pg_cron` job `expire-booking-holds` (every minute) only tidies the status. Holds last 15 minutes, then 30 minutes waiting for payment (staff confirm by hand until Phase 5); at most 3 open bookings per customer. Emails via SMTP (nodemailer; Mailpit locally) after the change is saved. Admin uses server actions; the public API accepts the cookie or `Authorization: Bearer`. The original plan follows.

- Tables: `bookings`, `booking_rooms`, `booking_guests`, `booking_nights`, `inventory_holds`.
- Statuses: `hold`, `pending_payment`, `confirmed`, `cancelled`, `failed`, `expired`, `checked_in`, `checked_out`.
- Atomic Postgres function `create_inventory_hold(...)` with row locks on `daily_inventory`; nights are `check_in <= stay_date < check_out`. Scheduled job expires holds.
- API: `/api/bookings/hold`, `/api/bookings` POST, `/api/bookings/[id]` GET. Customer `/my-bookings` lists own bookings.
- `notification.service.ts`: confirmation email only after commit.
**Acceptance:** a booking reduces inventory; expiry/cancel releases it; **two simultaneous requests cannot take the last room** (concurrency test required).

## Phase 5 — Payments (Razorpay)

> **As built:** tables `payments` (one open order per booking; `review_reason` `late_payment`/`amount_mismatch` until staff mark it handled), `refunds`, `payment_events` (webhook dedupe by Razorpay event id). Money is written only by `security definer` functions (`record_payment_order`, `open_payment_order`, `record_payment_captured`, `record_payment_failed`, `request_refund`, `record_refund_result`, `mark_payment_reviewed`), all service-role only except the two staff ones. A `PaymentProvider` interface with a Razorpay implementation and a `fake` one (development and tests; refused in production). The guest pays from the booking page with Razorpay Checkout; `/api/payments/verify` checks the signature and fetches the payment from Razorpay, and `/api/payments/webhook` checks the webhook signature; both feed `record_payment_captured`, which locks the payment row then the booking, so the booking is confirmed exactly once. Late or wrong-amount payments never confirm: they are flagged for a refund. Admin → **Payments** with **Needs attention (n)**; a **Payments** panel on each booking with **Check with Razorpay**, **Refund** (part or all, integer paise) and **Mark as handled**. Staff confirming by hand must say how it was paid. "Refunded" email to the guest. The original plan follows.

- Tables: `payments`, `refunds`. Secret key server-only.
- API: `/api/payments/order`, `/api/payments/verify`, `/api/payments/webhook` (signature, amount, currency, order↔booking checks; dedupe on event/payment ID).
- Hold → confirmed exactly once; late payment on expired hold → manual-review/refund path.
**Acceptance:** only a verified payment confirms an online booking; duplicate webhooks don't double-confirm.

## Phase 6 — OTA integration

> **As built (everything except the real provider, Task 9):** tables `ota_connections` (the secret is an environment variable name, `secret_reference`, hidden from staff by a column-list grant), `ota_mappings`, `ota_events` (deduped by connection and external event id), `ota_sync_logs` (one pending row per connection, action and room type or plan; dates merge). New `bookings` columns `ota_connection_id`, `external_reservation_id`, `ota_payment_model`, `ota_last_event_at`, `overbooked`; booking source `ota_other`. Inbound: `POST /api/ota/webhook/[provider]` checks the signature, stores each event, and applies it with `public.ota_apply_reservation`, which never refuses an OTA reservation for being sold out (it records it `overbooked`) and returns failures as event outcomes, so the webhook answers 200. Outbound: statement-level triggers queue sync rows; `POST /api/ota/worker` (shared secret) claims rows with `skip locked`, builds a fresh payload at send time and pushes through the adapter with backoff; `pg_cron` calls it every minute through `pg_net` using Vault secrets `ota_worker_url` and `ota_worker_secret`. `FakeAdapter` (refused in production) behind `ChannelManagerAdapter`. Admin → **OTA** with Connections, Mappings, Events and Sync log, **Needs attention (n)**, **Sync now** and **Retry** (`public.ota_retry`). OTA bookings show source, reservation id and payment terms, have no Razorpay actions, and cannot be cancelled by staff. **Open:** Task 9, the real provider's adapter, is blocked until the owner chooses a channel manager and shares its API docs and sandbox. The original plan follows.

- Tables: `ota_connections`, `ota_mappings`, `ota_events`, `ota_sync_logs`.
- `src/services/ota/ota-adapter.interface.ts`, `channel-manager.adapter.ts`, `webhook-processor.service.ts`.
- API: `/api/ota/webhook/[provider]`, `/api/admin/ota/sync`. Queue + retry; failures visible in admin.
- No scraping or automated OTA logins; manual extranet workflow if no API access.
**Acceptance:** reservation, modification, cancellation and inventory updates work in the provider sandbox.

## Phase 7 — Production readiness

Security review, concurrency tests, backups + tested restore, monitoring/error reporting, rate limits on login and booking endpoints, content, SEO, staging + production deploy, full spec §13 checklist.
**Acceptance:** end-to-end test passes; restore and incident process documented.
