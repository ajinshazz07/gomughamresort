# KovalamResort Phase 4 — Booking Engine Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A signed-in guest picks dates and a room, the room is held for them, they enter their details and get a booking they can see in **My bookings**. Staff see, confirm, cancel, assign rooms, check in and check out bookings, and take walk-in/phone bookings. A booking lowers availability, and cancelling or expiry gives it back. Two people can never take the last room.

**Architecture:** Bookings are written only by `security definer` Postgres functions (roles doc rule 5). They lock each (room type, night) in date order with a transaction-scoped advisory lock (the roadmap said row locks on `daily_inventory`; most dates have no inventory row, so an advisory lock per night gives the same one-at-a-time guarantee without creating rows), check availability again under the lock, and price the stay on the server from `daily_rates`. Availability stays calculated: Phase 3's `private.booked_rooms` now counts nights of live bookings, and a hold counts only while it has not expired, so a late expiry job can never block rooms. The website and the public API (`/api/bookings/*`, usable by another front end with a Bearer token) call the same services. Admin screens use server actions, as in Phases 2–3.

**Tech Stack:** As Phases 1–3 — Next.js 16.5 (Cache Components on), Supabase (Postgres, Auth, `pg_cron`), Zod, React Hook Form, shadcn/ui (Base UI), Vitest, Playwright, pgTAP. New: `nodemailer` (SMTP email).

**Spec:** `/Users/ajinsha/Downloads/KovalamResort_Full_System_Design.pdf` §7 (bookings, holds, nights), §8 (booking API), §12 Phase 4, §13; the roadmap's Phase 4 section; and `docs/architecture/roles-and-permissions.md` §3 (bookings permissions), §5 Phase 4 rows and "Phase 4 booking functions", §7, §8 (updated on this branch).

## Assumptions (owner answers still pending — Phase 0)

Each is one constant or one text, changeable later without a schema change.

| Question | Assumed until the owner answers |
|---|---|
| Hold length | Rooms are held **15 minutes** while the guest enters details (`HOLD_MINUTES`) |
| Payment window | After details are entered, the booking waits **30 minutes** for payment (`PAYMENT_MINUTES`), then expires. Online payment arrives in Phase 5; until then staff confirm by hand ("paid at the property") |
| Login to book | Required (a customer account). Guest checkout without an account: later |
| One booking | One room type and one rate plan per booking, 1–5 rooms of it |
| Guest cancels | Online only before the booking is confirmed. A confirmed booking: "Contact the resort" (refund rules unknown, Phase 5) |
| Staff cancel | Any time before check-in (`bookings.cancel`) |
| Open holds | At most 3 open (hold or pending payment) bookings per user |
| Email sender | `Kovalam Resort <bookings@kovalamresort.example>` via SMTP settings; locally Mailpit catches all mail |
| Room assignment | Physical rooms are assigned by staff before check-in; guests don't pick room numbers |

## Global Constraints

- "Store money as integer minor units (for INR, paise) … do not use floating-point values for money. Store timestamps in UTC and configure the resort timezone (likely Asia/Kolkata) for display and business rules."
- "A stay from check-in to check-out uses nights: check_in <= stay_date < check_out. A room is available only if every night in the requested stay has enough remaining inventory."
- "Create inventory holds inside a database transaction … two simultaneous requests cannot take the last room" (roadmap acceptance; concurrency test required).
- "Never trust prices sent by the browser; calculate totals on the server."
- "Send the confirmation email only after the booking is committed."
- "Rate-limit login and public booking endpoints." "Validate all route input using a schema library such as Zod; enforce limits."
- Booking statuses exactly: `hold`, `pending_payment`, `confirmed`, `cancelled`, `failed`, `expired`, `checked_in`, `checked_out` (`failed` is used from Phase 5).
- Access rules exactly as the roles doc (§5 Phase 4 rows, Phase 4 functions, §7). Functions `security definer`, `set search_path = ''`, permission or ownership checked inside, `execute` revoked from `public`/`anon`.
- User-facing database errors use these SQLSTATEs, mapped once in `src/lib/bookings/errors.ts`: `22023` bad input → 400, `KR001` sold out / no longer available → 409, `KR002` wrong status for that action → 409, `KR003` too many open bookings → 429, `42501` → 403 (404 for reads of someone else's booking).
- Staff booking actions are audited with `logAdminAction` (§8): `booking.created`, `booking.confirmed`, `booking.cancelled`, `booking.rooms_assigned`, `booking.checked_in`, `booking.checked_out`; metadata `{reference, from, to}` only, no guest details.
- Every admin page calls `requirePagePermission(...)`; every server action calls `requirePermission(...)`.
- Cache Components rules from Phases 1–3 apply; no `[WebServer] Error` lines in e2e output except the known forbidden-redirect class.
- E2e tests make their own room types (`createTestRoomType`) and never book the three demo room types. **Stop the user's dev server before a full e2e run** (it shares the local database).

## Review Focus

1. **The last room, requested twice at the same moment** (or 20 times): exactly one hold succeeds; the others get "Sorry, those dates just sold out." and nothing is half-written. (Task 4 e2e, real parallel requests)
2. **A hold that expired a moment ago, before the expiry job ran:** it no longer blocks the room for others, and completing or confirming it is refused with "This booking has expired." (Task 2 pgTAP, using a hold whose `expires_at` is in the past)
3. **Price changes and tampering:** totals come from `daily_rates` at hold time and are stored per night; a manager changing the price afterwards doesn't change a held or confirmed booking; any price field sent by the client is ignored. (Task 2 pgTAP, Task 4 e2e)
4. **The same action twice:** confirming twice, cancelling twice, cancelling after check-in, two staff clicking at once — exactly one change happens, the rest get a clear message, and one audit row is written. (Task 3 pgTAP, Task 7 e2e)
5. **Someone else's booking:** a customer asking for another customer's booking by id or reference, through the API or `/my-bookings/<ref>`, gets "not found" (404), never its details. (Task 4 e2e, Task 6 e2e)

---

## File structure

```
supabase/migrations/20261215000001_bookings.sql          # enum, tables, RLS, grants, booked_rooms replacement
supabase/migrations/20261215000002_booking_functions.sql # hold/complete/cancel/confirm/expire + pg_cron job
supabase/migrations/20261215000003_booking_staff.sql     # assign rooms, check in/out, staff_create_booking
supabase/tests/database/bookings.test.sql                # tables & access
supabase/tests/database/booking_flow.test.sql            # holds, pricing, expiry, transitions
supabase/config.jsonc                                    # local_smtp.smtp_port 54325 (Mailpit SMTP)
src/lib/bookings/{schemas,status,errors,reference}.ts    # Zod input, labels, SQLSTATE → HTTP/user message
src/lib/supabase/request.ts                              # Supabase client from cookie or Bearer token
src/services/bookings/bookings.service.ts                # guest: hold, complete, cancel, get, list own
src/services/bookings/staff-bookings.service.ts          # staff: list, get, confirm, cancel, assign, check in/out, create
src/services/notifications/{mailer,notification.service,templates}.ts
src/app/api/bookings/hold/route.ts, src/app/api/bookings/route.ts, src/app/api/bookings/[id]/route.ts
src/app/(website)/book/page.tsx, book/[reference]/page.tsx, book/actions.ts
src/app/my-bookings/page.tsx, my-bookings/[reference]/page.tsx, my-bookings/actions.ts
src/app/admin/(panel)/bookings/{page,actions}.tsx|ts, bookings/[reference]/page.tsx, bookings/new/page.tsx
src/components/website/booking/*, src/components/admin/bookings/*
tests/unit/booking-*.test.ts, tests/e2e/booking-*.spec.ts, tests/e2e/helpers/bookings.ts
```

---

### Task 1: Booking tables, access rules and live availability

**Files:**
- Create: `supabase/migrations/20261215000001_bookings.sql`, `supabase/tests/database/bookings.test.sql`
- Modify: `src/types/database.ts` (regenerate with `npx supabase gen types typescript --local`)

**Interfaces:**
- Consumes: `public.room_types`, `public.rate_plans`, `public.rooms`, `public.booking_sources`, `public.profiles`, `public.has_permission`, `private.default_resort_id()`, `private.set_updated_at()` (Phases 1–3).
- Produces:
  - `create type public.booking_status as enum ('hold','pending_payment','confirmed','cancelled','failed','expired','checked_in','checked_out')`.
  - `public.bookings`: `id uuid pk`, `reference text unique` (format `KR-` + 6 of `ABCDEFGHJKMNPQRSTUVWXYZ23456789`), `resort_id`, `customer_id uuid null → profiles` (null for walk-ins without an account), `source_id → booking_sources`, `status booking_status`, `room_type_id`, `rate_plan_id`, `room_type_name text`, `rate_plan_name text`, `meal_plan`, `cancellation_policy text` (snapshots), `check_in date`, `check_out date` (check `> check_in`, ≤ 30 nights), `adults int`, `children int`, `rooms_count int` (1–5), `subtotal_minor bigint`, `tax_minor bigint`, `total_minor bigint` (check `= subtotal + tax`, all ≥ 0), `currency text default 'INR'`, `guest_name`, `guest_email`, `guest_phone` (text, nullable until details), `special_requests text` (≤ 500), `staff_note text` (≤ 500), `cancel_reason text` (≤ 500), `confirmed_at`, `cancelled_at`, `checked_in_at`, `checked_out_at`, `created_by uuid`, `created_at`, `updated_at`.
  - `public.booking_nights`: `(booking_id, stay_date)` pk, `room_type_id`, `rooms int`, `price_minor int` (per room), `tax_minor int` (per room).
  - `public.booking_guests`: `id`, `booking_id`, `full_name` (≤ 100), `is_lead bool`.
  - `public.booking_rooms`: `(booking_id, room_id)` pk, `assigned_by`, `assigned_at`.
  - `public.inventory_holds`: `booking_id pk → bookings`, `expires_at timestamptz`, `released_at timestamptz null`, `release_reason text null` (`converted` | `cancelled` | `expired`).
  - Indexes: `booking_nights(room_type_id, stay_date)`, `bookings(customer_id, created_at desc)`, `bookings(check_in)`, `bookings(status)`, `inventory_holds(expires_at) where released_at is null`.
  - `private.booked_rooms(p_room_type_id uuid, p_stay_date date) returns integer` replaced (`create or replace`, same signature): sum of `booking_nights.rooms` for bookings with status `confirmed`/`checked_in`, or status `hold`/`pending_payment` with an unreleased hold whose `expires_at > now()`.
  - RLS per roles doc §5: select own (`customer_id = auth.uid()`) or `bookings.view`; children tables via parent; `booking_rooms` and `inventory_holds` staff only; **no** insert/update/delete grants to `anon`/`authenticated`.

- [ ] **Step 1: Write `bookings.test.sql` (failing):** tables exist with RLS on; `has_type booking_status` with the 8 labels in order; a customer sees only their own booking rows and nights (two customers, fixture rows inserted as `postgres`); front desk (`bookings.view`) sees all; editor sees none; anon sees none; `insert`/`update`/`delete` on all five tables by `authenticated` throws `42501`; `customer` cannot read `booking_rooms` or `inventory_holds` even for their own booking; total check rejects `subtotal 100 + tax 5 ≠ total 106`; `private.booked_rooms` counts a confirmed booking (2 rooms → 2), counts an open hold, does **not** count a hold with `expires_at = now() - interval '1 second'`, a released hold, a cancelled, expired or checked-out booking; `public.search_availability` shows `rooms_left` lowered by a confirmed booking.
- [ ] **Step 2: Run** `npm run test:db` — Expected: FAIL (`bookings` missing).
- [ ] **Step 3: Write the migration** as the Interfaces block says; `set_updated_at` trigger on `bookings`.
- [ ] **Step 4: Run** `npx supabase db reset && npm run test:db` — Expected: PASS (all files). Regenerate types; `npm run typecheck` passes.
- [ ] **Step 5: Commit** `git commit -m "add booking tables and count bookings in availability"`

### Task 2: Holds, checkout, cancel, confirm and expiry functions

**Files:**
- Create: `supabase/migrations/20261215000002_booking_functions.sql`, `supabase/tests/database/booking_flow.test.sql`

**Interfaces:**
- Consumes: Task 1 tables; `public.search_availability` (Phase 3) for the same validation messages and the sellability rules; `private.gst_minor`, `private.resort_today`.
- Produces (all `security definer set search_path = ''`):
  - `private.lock_nights(p_room_type_id uuid, p_check_in date, p_check_out date) returns void` — `pg_advisory_xact_lock(hashtextextended(room_type_id::text || ':' || stay_date::text, 0))` for each night **in date order**.
  - `private.place_booking(p_customer_id uuid, p_source_code text, p_rate_plan_id uuid, p_check_in date, p_check_out date, p_adults int, p_children int, p_rooms int, p_status booking_status, p_hold_minutes int, p_created_by uuid) returns public.bookings` — locks nights, then requires a row for this plan from `public.search_availability(...)` (else `KR001` "Sorry, those dates just sold out. Please choose another room or dates."), writes the booking with snapshots and server-side totals, one `booking_nights` row per night (per-room price and `private.gst_minor`), and an `inventory_holds` row when `p_status = 'hold'`. Reference generated with retry on collision.
  - `public.create_booking_hold(p_rate_plan_id uuid, p_check_in date, p_check_out date, p_adults int, p_children int, p_rooms int) returns table (booking_id uuid, reference text, expires_at timestamptz, total_minor bigint)` — needs `auth.uid()` of an active profile (else `42501`); more than 3 open bookings → `KR003` "You already have 3 bookings waiting. Finish or cancel one first."; `HOLD_MINUTES = 15`; source `direct`. Grant: `authenticated`, `service_role`.
  - `public.complete_booking(p_booking_id uuid, p_guest_name text, p_guest_email text, p_guest_phone text, p_special_requests text) returns void` — owner only (others: `42501`); locks the booking row (`for update`); status must be `hold` with an open hold (expired → `KR002` "This booking has expired. Please search again."); stores guest fields (+ one `booking_guests` lead row), status → `pending_payment`, hold `expires_at = now() + 30 minutes`.
  - `public.cancel_booking(p_booking_id uuid, p_reason text) returns void` — owner: only from `hold`/`pending_payment`; staff with `bookings.cancel`: from `hold`/`pending_payment`/`confirmed`; otherwise `KR002` "This booking can't be cancelled now."; sets `cancelled`, `cancelled_at`, `cancel_reason`, releases the hold (`cancelled`).
  - `public.confirm_booking(p_booking_id uuid, p_note text) returns void` — `bookings.update`; from `pending_payment` (or `hold`) with an open hold only; status `confirmed`, `confirmed_at`, `staff_note`, hold released (`converted`). Already confirmed → `KR002` "This booking is already confirmed.".
  - `private.expire_holds() returns integer` — bookings in `hold`/`pending_payment` whose hold is unreleased and past `expires_at` → `expired`, hold released (`expired`); returns how many. Scheduled: `create extension if not exists pg_cron; select cron.schedule('expire-booking-holds', '* * * * *', 'select private.expire_holds()');`.
- Constants live at the top of the migration as SQL comments + literals: `HOLD_MINUTES 15`, `PAYMENT_MINUTES 30`, `MAX_OPEN_BOOKINGS 3`.

- [ ] **Step 1: Write `booking_flow.test.sql` (failing),** fixture room type with 1 room and rates (reuse Phase 3's `pg_temp` helper style). Assertions:
  - a hold returns a `KR-` reference, total = sum of nights' price + GST (2 nights at ₹6,500 → `1365000`), `expires_at` ≈ now() + 15 min, and `search_availability` now returns no offer for that type (1 room held);
  - a second hold for the same night → `throws_ok ... 'KR001'`;
  - **RF#2:** setting the hold's `expires_at` to the past makes the type sellable again *before* `expire_holds()` runs; `complete_booking` on it → `KR002`; `expire_holds()` then returns 1 and sets `expired`;
  - **RF#3:** after a hold, updating `daily_rates.price_minor` leaves the booking's `total_minor` and `booking_nights` unchanged;
  - a 4th open booking by the same user → `KR003`; another user's `complete_booking`/`cancel_booking` → `42501`;
  - owner cancels a `pending_payment` booking → `cancelled`, room sellable again; owner cancelling a `confirmed` one → `KR002`; front desk (no `bookings.cancel`) → `42501`; manager → ok;
  - `confirm_booking` twice → second `KR002`; editor → `42501`;
  - `anon` cannot execute any of these; `authenticated` cannot execute `private.*`;
  - `cron.job` has `expire-booking-holds` with schedule `* * * * *`.
- [ ] **Step 2: Run** `npm run test:db` — Expected: FAIL.
- [ ] **Step 3: Write the migration.**
- [ ] **Step 4: Run** `npx supabase db reset && npm run test:db` — Expected: PASS. Regenerate types.
- [ ] **Step 5: Commit** `git commit -m "add booking hold, checkout, cancel, confirm and expiry functions"`

### Task 3: Staff functions — rooms, check-in/out, walk-in bookings

**Files:**
- Create: `supabase/migrations/20261215000003_booking_staff.sql`
- Modify: `supabase/tests/database/booking_flow.test.sql`

**Interfaces:**
- Consumes: Task 2 `private.place_booking`, `private.lock_nights`.
- Produces:
  - `public.assign_booking_rooms(p_booking_id uuid, p_room_ids uuid[]) returns void` — `bookings.update`; booking `confirmed`/`checked_in`; exactly `rooms_count` distinct rooms of the booking's room type, none `retired`; none assigned to another `confirmed`/`checked_in` booking whose stay overlaps (`a.check_in < b.check_out and b.check_in < a.check_out`) → `KR002` "Room 104 is already given to another booking on those dates."; replaces earlier assignments.
  - `public.check_in_booking(p_booking_id uuid) returns void` — `bookings.update`; `confirmed`, rooms assigned (else `KR002` "Assign rooms before check-in."), `private.resort_today()` between `check_in` and `check_out - 1` (else `KR002` "Check-in opens on the arrival date."); → `checked_in`, `checked_in_at`.
  - `public.check_out_booking(p_booking_id uuid) returns void` — `bookings.update`; `checked_in` → `checked_out`, `checked_out_at`; assigned rooms' status → `dirty`.
  - `public.staff_create_booking(p_rate_plan_id uuid, p_check_in date, p_check_out date, p_adults int, p_children int, p_rooms int, p_source_code text, p_guest_name text, p_guest_email text, p_guest_phone text, p_special_requests text, p_customer_id uuid default null) returns table (booking_id uuid, reference text)` — `bookings.create`; source must be `walk_in` or `phone` (others `22023`); `private.place_booking(..., 'confirmed', ...)`; guest name required.
- All status-changing functions lock the booking row `for update` first (RF#4).

- [ ] **Step 1: Add failing assertions:** assign 1 room then check in on the arrival date (fixture uses `check_in = private.resort_today()`) → `checked_in`; check-in before assigning → `KR002`; assigning a room already given to an overlapping confirmed booking → `KR002`; back-to-back stays (one checks out the day the other checks in) may share a room; cancel after check-in → `KR002`; check-out sets room `dirty`; `staff_create_booking` by front desk creates `confirmed` with source `walk_in` and lowers availability; by editor → `42501`; with source `direct` → `22023`; walk-in for a sold-out night → `KR001`.
- [ ] **Step 2: Run** `npm run test:db` — Expected: FAIL.
- [ ] **Step 3: Write the migration.**
- [ ] **Step 4: Run** `npx supabase db reset && npm run test:db` — Expected: PASS. Regenerate types.
- [ ] **Step 5: Commit** `git commit -m "add room assignment, check-in/out and walk-in bookings"`

### Task 4: Booking services and the public booking API

**Files:**
- Create: `src/lib/bookings/schemas.ts`, `status.ts`, `errors.ts`, `src/lib/supabase/request.ts`, `src/services/bookings/bookings.service.ts`, `src/app/api/bookings/hold/route.ts`, `src/app/api/bookings/route.ts`, `src/app/api/bookings/[id]/route.ts`, `tests/unit/booking-schemas.test.ts`, `tests/unit/booking-errors.test.ts`, `tests/e2e/helpers/bookings.ts`, `tests/e2e/booking-api.spec.ts`, `tests/e2e/booking-concurrency.spec.ts`

**Interfaces:**
- Consumes: Tasks 1–3 functions; `hit_rate_limit` (Phase 3); `availabilityQuerySchema` (Phase 3).
- Produces:
  - `holdRequestSchema = availabilityQuerySchema.extend({ ratePlanId: z.guid() })`, type `HoldRequest` (idempotent, no transforms — Phase 3 ruling); `guestDetailsSchema = { bookingId: z.guid(), guestName: 2–100, guestEmail: email, guestPhone: same rule as `src/lib/validation/guest.ts` but required, specialRequests: ≤ 500 default "" }`.
  - `BOOKING_STATUS_LABELS: Record<BookingStatus,string>` — Held, Waiting for payment, Confirmed, Cancelled, Payment failed, Expired, Checked in, Checked out.
  - `bookingErrorFor(e: {code?: string; message: string}): { status: number; message: string } | null` per Global Constraints; `null` for unknown errors (→ 500 "Something went wrong. Please try again.").
  - `getRequestSupabase(request: Request)`: server client from the session cookie, or with `Authorization: Bearer <jwt>` when present.
  - `BookingView = { id, reference, status, statusLabel, checkIn, checkOut, nights, adults, children, rooms, roomTypeName, ratePlanName, mealPlan, cancellationPolicy, subtotalMinor, taxMinor, totalMinor, currency: "INR", guestName, guestEmail, guestPhone, specialRequests, holdExpiresAt: string | null, canCancel: boolean, createdAt }`.
  - Service (`server-only`, each takes the request's Supabase client): `holdBooking(db, input) → { bookingId, reference, expiresAt, totalMinor }`, `completeBooking(db, input) → BookingView`, `cancelOwnBooking(db, id, reason) → BookingView`, `getBooking(db, idOrReference) → BookingView | null` (RLS decides visibility), `listOwnBookings(db) → BookingView[]` (newest first). Errors thrown as `BookingError extends UserFacingError` carrying `status`.
  - Routes: `POST /api/bookings/hold` body = `holdRequestSchema` → 201 `{ booking }`; `POST /api/bookings` body = `guestDetailsSchema` → 200 `{ booking }`; `GET /api/bookings/[id]` → 200 `{ booking }` or 404 `{ error: "Booking not found." }`. No session → 401 `{ error: "Sign in to book." }`. Rate limit `hold:<userId>` and `hold-ip:<address>` at 10/min → 429 with `Retry-After: 60`. Always `Cache-Control: no-store`. Extra body fields (e.g. `totalMinor`) are ignored.
  - E2e helpers: `createTestCustomerSession()` → `{ userId, accessToken }`; `holdViaApi(request, token, body)`.

- [ ] **Step 1: Unit tests (failing):** schemas accept a valid hold, reject a missing plan id, keep parsed output re-parseable (idempotence test as Phase 3); `bookingErrorFor({code:'KR001'})` → `{status:409, message}` with the database message, `42501` → 403, `XX000` → `null`.
- [ ] **Step 2: E2e (failing) `booking-api.spec.ts`:** hold with a Bearer token → 201 with `reference` matching `/^KR-[A-Z2-9]{6}$/` and `status: "hold"`; complete → `pending_payment` with guest details; **RF#3:** a hold body with `totalMinor: 1` still returns the server total; **RF#5:** a second customer's `GET /api/bookings/<id>` → 404, and by reference → 404; no token → 401; 11th hold in a minute → 429; invalid dates → 400 with the Phase 3 message.
- [ ] **Step 3: E2e (failing) `booking-concurrency.spec.ts` — RF#1 / acceptance:** a test room type with **1 room**; 20 different customers send `POST /api/bookings/hold` for the same nights **in parallel** (`Promise.all`); exactly 1 response is 201, 19 are 409 "Sorry, those dates just sold out. Please choose another room or dates."; the database has exactly one booking for that type; `/api/availability` then shows no offer for it.
- [ ] **Step 4: Run** `npx vitest run tests/unit/booking-* && npx playwright test tests/e2e/booking-api.spec.ts tests/e2e/booking-concurrency.spec.ts` — Expected: FAIL.
- [ ] **Step 5: Implement** the lib files, `request.ts`, the service and the three routes.
- [ ] **Step 6: Run** the Step 4 command — Expected: PASS.
- [ ] **Step 7: Commit** `git commit -m "add booking services and the public booking API"`

### Task 5: Booking emails

**Files:**
- Create: `src/services/notifications/mailer.ts`, `templates.ts`, `notification.service.ts`, `tests/unit/booking-email.test.ts`
- Modify: `package.json` (`nodemailer`, `@types/nodemailer`), `src/lib/env.server.ts` (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`, all optional), `.env.example`, `supabase/config.jsonc` (`local_smtp.smtp_port: 54325`), `tests/e2e/helpers/mailpit.ts` (`latestEmailFor(to) → { subject, text }`)

**Interfaces:**
- Produces:
  - `bookingEmail(kind: "received" | "confirmed" | "cancelled", b: BookingView, siteUrl: string): { subject: string; text: string; html: string }` — subjects: `Booking KR-XXXXXX received`, `Booking KR-XXXXXX confirmed`, `Booking KR-XXXXXX cancelled`; body has dates (e.g. "Mon 21 Dec 2026 → Wed 23 Dec 2026, 2 nights"), room type, plan, guests, total in ₹ (`formatInr`), the cancellation policy and a link `${siteUrl}/my-bookings/${reference}`. HTML-escaped guest text.
  - `sendBookingEmail(kind, booking): Promise<void>` — called by services **after** the database call returned (committed). Never throws: failures are logged with `console.error` and the reference only. No `SMTP_HOST` → logs "email skipped" in development.
  - Sent: `received` after `completeBooking`; `confirmed` after staff confirm and after a walk-in with an email; `cancelled` after any cancel.

- [ ] **Step 1: Unit test (failing):** `bookingEmail("confirmed", sample)` subject is `Booking KR-ABC234 confirmed`, text contains `₹13,650.00`, `2 nights`, the policy and the link; a guest name `<b>Ann</b>` is escaped in `html`.
- [ ] **Step 2: Run** `npx vitest run tests/unit/booking-email.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement**; local `.env.local` gets `SMTP_HOST=127.0.0.1`, `SMTP_PORT=54325` (documented in README; `.env.local` is not committed).
- [ ] **Step 4: Run** the unit test — PASS; add to `booking-api.spec.ts`: after completing, `latestEmailFor(guestEmail)` subject is `Booking <ref> received`. Run it — PASS (after `npx supabase stop && npx supabase start` for the SMTP port).
- [ ] **Step 5: Commit** `git commit -m "send booking emails after the booking is saved"`

### Task 6: Guest booking pages

**Files:**
- Create: `src/app/(website)/book/page.tsx`, `book/[reference]/page.tsx`, `book/actions.ts`, `src/app/my-bookings/[reference]/page.tsx`, `src/app/my-bookings/actions.ts`, `src/components/website/booking/{search-form,offer-list,guest-details-form,hold-countdown,booking-summary}.tsx`, `tests/e2e/booking-guest.spec.ts`
- Modify: `src/app/my-bookings/page.tsx` (list), `src/app/(website)/rooms/[slug]/page.tsx` ("Check availability" link to `/book?roomType=<slug>`), website header (a "Book" link)

**Interfaces:**
- Consumes: Task 4 services and schemas; Phase 3 `searchAvailability` and the availability rate limit (move the address/limit check into `src/services/pricing/search-limit.ts` so `/book` and `/api/availability` share it).
- Produces:
  - `/book?checkIn&checkOut&adults&children&rooms[&roomType]` — search form (dates default to tomorrow → +2 nights in resort time), offers grouped by room type with plan, meal plan, total for the stay incl. GST, "N left" when ≤ 3, button **Book** per offer. Invalid input shows the Phase 3 message.
  - `startBookingAction(input: HoldRequest)` — not signed in → redirect `/login?next=<current /book URL>`; else hold → redirect `/book/<reference>`; `KR001`/`KR003` → message on the page.
  - `/book/[reference]` — owner only (else `notFound()`); summary, "Held for you until 14:35" + live countdown; form **Your details** (Full name, Email, Phone, Special requests) prefilled from the profile; **Confirm booking** → `completeBookingAction` → redirect `/my-bookings/<reference>`; expired → "This booking has expired. Please search again." with a link back to `/book` with the same search.
  - `/my-bookings` — list: reference, room type, dates, status label, total; empty text kept. `/my-bookings/[reference]` — detail; "Waiting for payment: online payment is coming soon; the resort will contact you to confirm." for `pending_payment`; **Cancel booking** (confirm dialog) when `canCancel`; a confirmed booking says "To change or cancel, contact the resort." with the settings phone/email.

- [ ] **Step 1: E2e (failing):** a signed-out visitor searches, clicks **Book**, is sent to log in, comes back to the same search, books, sees the countdown, fills details, confirms, lands on `/my-bookings/<ref>` with "Waiting for payment", the list shows the booking, and `/api/availability` shows one room fewer; cancel from the detail page → status "Cancelled" and the room is back; **RF#5:** another customer opening `/my-bookings/<ref>` and `/book/<ref>` gets the 404 page; a 390px-wide check of `/book` and `/my-bookings/<ref>` has no sideways overflow.
- [ ] **Step 2: Run** `npx playwright test tests/e2e/booking-guest.spec.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — PASS. Lint and typecheck clean.
- [ ] **Step 5: Commit** `git commit -m "add the guest booking flow and My bookings"`

### Task 7: Admin bookings

**Files:**
- Create: `src/services/bookings/staff-bookings.service.ts`, `src/app/admin/(panel)/bookings/page.tsx`, `bookings/[reference]/page.tsx`, `bookings/actions.ts`, `src/components/admin/bookings/{bookings-table,booking-actions,assign-rooms-form}.tsx`, `tests/e2e/bookings-admin.spec.ts`
- Modify: `src/components/admin/admin-sidebar.tsx` (Bookings href `/admin/bookings`), `src/app/admin/(panel)/guests/[id]/page.tsx` (the guest's bookings replace "Bookings will appear here from Phase 4.")

**Interfaces:**
- Produces:
  - `listBookings({ status?, from?, to?, q?, page }) → { bookings: BookingView[]; total }` (`bookings.view`; arrival date range; `q` matches reference, guest name, email or phone with escaped `ilike`; 25 per page; arrivals soonest first).
  - `getStaffBooking(reference) → (BookingView & { source, assignedRooms: {id, roomNumber}[], availableRooms: {id, roomNumber}[] }) | null`.
  - `confirmBooking(id, note)`, `cancelBooking(id, reason)` (reason 1–500 required), `assignRooms(id, roomIds)`, `checkIn(id)`, `checkOut(id)` — each `requirePermission` (update/cancel), the RPC, `logAdminAction` (§8, `{reference, from, to}`), then the email where Task 5 says. Actions return "Booking confirmed.", "Booking cancelled.", "Rooms assigned.", "Checked in.", "Checked out." and call `refresh()` (availability is uncached, so no cache tag changes).
  - `/admin/bookings` — filters (Status, Arriving from/to, Search) as a GET form; table "Bookings": Reference (link), Guest, Room type × rooms, Arrive, Leave, Status, Total.
  - `/admin/bookings/[reference]` — details, history timestamps, and buttons shown by permission and status: **Confirm (paid at property)**, **Assign rooms** (checkboxes of `availableRooms`, exactly N), **Check in**, **Check out**, **Cancel booking** (reason).

- [ ] **Step 1: E2e (failing):** front desk confirms a pending booking (made via API helper) → "Confirmed", one `booking.confirmed` audit row, the guest gets a "confirmed" email; **RF#4:** two browser pages confirm the same booking → one "Booking confirmed.", the other "This booking is already confirmed.", still one audit row; front desk sees no **Cancel booking** button and its action is refused; manager cancels with a reason → "Cancelled", room back in `/api/availability`; assign a room, check in (booking arriving today), check out → room status Dirty on `/admin/rooms`; editor opening `/admin/bookings` is sent to the dashboard with `?error=forbidden`; the guest's admin page lists the booking.
- [ ] **Step 2: Run** `npx playwright test tests/e2e/bookings-admin.spec.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** `git commit -m "add bookings to the admin panel"`

### Task 8: Walk-in and phone bookings

**Files:**
- Create: `src/app/admin/(panel)/bookings/new/page.tsx`, `src/components/admin/bookings/new-booking-form.tsx`, `tests/e2e/bookings-walk-in.spec.ts`
- Modify: `src/services/bookings/staff-bookings.service.ts` (`createStaffBooking`), `bookings/actions.ts`

**Interfaces:**
- Produces: `createStaffBooking(input: HoldRequest & { source: "walk_in" | "phone"; guestName; guestEmail?: string; guestPhone; specialRequests? }) → { reference }` (`bookings.create`; audit `booking.created`; "confirmed" email when an email is given). Page `/admin/bookings/new`: the same search fields, the offers, pick one, then guest details and **Source** (Walk-in / Phone) → **Create booking** → redirect `/admin/bookings/<reference>`. A "New booking" link on `/admin/bookings` for `bookings.create`.

- [ ] **Step 1: E2e (failing):** front desk creates a phone booking for a test room type → detail page shows "Confirmed", source "Phone"; availability drops; `booking.created` audited; with no rooms left the page shows "Sorry, those dates just sold out. Please choose another room or dates."; editor gets forbidden.
- [ ] **Step 2: Run** `npx playwright test tests/e2e/bookings-walk-in.spec.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** `git commit -m "add walk-in and phone bookings"`

### Task 9: Docs and the full gate

**Files:**
- Modify: `README.md` (booking flow, emails/Mailpit at http://127.0.0.1:54324, SMTP env vars, the booking API for other front ends with a Bearer example), `docs/superpowers/plans/2026-12-12-kovalamresort-roadmap.md` (Phase 4 "As built"), `tests/e2e/inventory-admin.spec.ts` (a confirmed booking shows "Booked 1" on the inventory calendar)

- [ ] **Step 1: Add the inventory calendar assertion (failing first if the label differs), run it — PASS.**
- [ ] **Step 2: Update the docs.**
- [ ] **Step 3: Full gate from clean (dev server stopped):** `npx supabase db reset && npm run lint && npm run typecheck && npm test && npm run test:db && npm run test:e2e && npm run build` — Expected: all pass, `EXIT 0`.
- [ ] **Step 4: Manual checks:** 390px width on `/book`, `/book/<ref>`, `/my-bookings/<ref>`, `/admin/bookings`, `/admin/bookings/<ref>`; `grep -r service_role .next/static` finds nothing; `curl` a hold with a Bearer token.
- [ ] **Step 5: Commit** `git commit -m "document Phase 4"`; then reset the local database, recreate the four staff logins and tell the user.
