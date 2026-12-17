# KovalamResort Phase 6: OTA Channel Manager Integration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reservations, modifications and cancellations made on OTAs (Booking.com, Agoda, Expedia, MakeMyTrip) arrive through one channel manager and become bookings exactly once. Every change to availability or rates on our side is pushed back out through a retrying queue. Staff can see and retry anything that failed.

**Architecture:**
- **One adapter per channel manager.** Provider code sits behind `ChannelManagerAdapter` (`src/services/ota/ota-adapter.interface.ts`), and every provider payload is translated into one internal `OtaReservationEvent`. This plan builds the provider-neutral core and a `fake` adapter, used in local development and tests and refused in production. The real provider's adapter is Task 9, blocked until the owner chooses one.
- **Inbound.** `POST /api/ota/webhook/[provider]`:
  1. checks the signature;
  2. stores each event in `ota_events` (unique per connection and external event ID);
  3. applies it through one `security definer` function, `public.ota_apply_reservation`. This locks the nights, writes the booking at the OTA's price, and **never refuses an OTA reservation because we are sold out**: it records the booking and flags it `overbooked`.
- **Outbound.**
  - Triggers on bookings, nights, holds, inventory and rates queue rows in `ota_sync_logs`, merged by connection, action and room type or rate plan.
  - A worker route (`POST /api/ota/worker`) claims rows with `FOR UPDATE SKIP LOCKED` and builds a fresh payload at send time, so nothing stale is sent. It pushes through the adapter and records the result, with backoff.
  - `pg_cron` calls the worker every minute through `pg_net`.
  - Guest checkout never waits on an OTA.

**Tech Stack:** As in Phases 1–5: Next.js 16.5 (Cache Components on), Supabase (Postgres, Auth, `pg_cron`), Zod, React Hook Form, shadcn/ui, Vitest, Playwright and pgTAP. New: the Postgres extensions `pg_net` (HTTP from cron) and Supabase Vault (worker URL and secret). **No new npm dependency.**

**Spec:**
- `/Users/ajinsha/Downloads/KovalamResort_Full_System_Design.pdf`:
  - §6 (pattern and integration rules);
  - §7 (`ota_connections`, `ota_mappings`, `ota_events`, `ota_sync_logs`, `booking_sources`);
  - §8 (`/api/ota/webhook/[provider]`, `/api/admin/ota/sync`, `services/ota/*`);
  - §10 (secrets, webhooks, monitoring of OTA sync failures);
  - §12 Phase 6;
  - §13 ("Duplicate … OTA webhooks do not create duplicate bookings", "OTA cancellations and modifications update internal records correctly", "OTA sync failure is visible to admin and can be retried safely");
  - §14 (which OTAs, existing channel manager).
- The roadmap's Phase 6 section.
- `docs/architecture/roles-and-permissions.md`:
  - §3: `ota.view` (manager, admin), `ota.sync` (manager, admin), `ota.manage` (admin);
  - §5: rows for `ota_connections`, `ota_mappings`, `ota_events`, `ota_sync_logs`, and `bookings` "svc (OTA, Phase 6)";
  - §7: `/api/ota/webhook/[provider]` (signature only), `/api/admin/ota/sync` (`ota.sync`);
  - §8: "OTA connection and mapping changes, manual OTA syncs" are audited.

## Assumptions (owner answers still pending: Phase 0, spec §14)

| Question | Assumed until the owner answers |
|---|---|
| Which channel manager? | **Unknown.** This plan builds against `fake`; Task 9 adds the chosen provider (STAAH, eZee Centrix, AxisRooms, SiteMinder or Channex) once its API docs and sandbox are in hand |
| Which OTAs? | Booking.com, Agoda, Expedia, MakeMyTrip (already seeded in `booking_sources`) plus a new `ota_other` ("Other OTA") |
| Who collects payment? | Per reservation, from the provider payload: `ota_collect` (the OTA pays the resort) or `pay_at_property`. No Razorpay order is ever created for an OTA booking |
| Price and tax | **The OTA's amounts are stored as sent** (`total_minor`, `tax_minor`). Our `daily_rates` price is not applied to OTA bookings |
| Overbooking | An OTA reservation is always recorded. If a night has fewer rooms left than it needs, the booking is `confirmed` with `overbooked = true` and shown to staff |
| Sync horizon | Availability and rates are pushed for **today to today + 365 days** (`OTA_HORIZON_DAYS = 365`) |

## Global Constraints

- Amounts are integer paise (`bigint`), currency `INR` only. An event in any other currency fails with the outcome `Currency XXX is not supported.`
- Dates are resort-local (`Asia/Kolkata`); nights are `check_in <= stay_date < check_out`. Use the existing `private.resort_today()`.
- All OTA writes run in `security definer` functions with `set search_path = ''`, executable by `service_role` only, except `public.ota_retry` (`ota.sync`) and the table writes for connections and mappings (`ota.manage`, through RLS).
- Credentials are never stored in the database. `ota_connections.secret_reference` names a server environment variable matching `^OTA_[A-Z0-9_]{1,60}$`, and the value is read with `process.env[ref]` on the server only. Column `secret_reference` is revoked from `authenticated`, as in roles §5.
- No scraping and no automated OTA or extranet logins (spec §6).
- The `fake` adapter is refused when `VERCEL_ENV === "production"`; it throws `OtaConfigError("The fake channel manager cannot run in production.")`.
- Every task follows the roadmap build process: permissions doc first, migration, pgTAP, `supabase db reset && npm run test:db`, regenerate `src/types/database.ts`, then services, routes, UI. e2e runs only against local Supabase (Playwright enforces this).
- Audit actions (`admin_audit_logs`):
  - `ota.connection_created`, `ota.connection_updated`;
  - `ota.mapping_created`, `ota.mapping_deleted`;
  - `ota.sync_requested`, `ota.retried` (metadata `{ kind, id }`).

## Review Focus

1. **An OTA reservation for nights we've already sold out:** it is recorded as `confirmed` with `overbooked = true` and appears in "Needs attention". It is never rejected, and neither the webhook nor the function raises an error (Task 3 test `sold-out dates still import, flagged overbooked`).
2. **Events out of order:**
   - a cancellation or modification before its "new": the event is `failed` with "Reservation not found yet.", and retrying after the "new" applies it;
   - a modification older than the last one applied: `ignored` with "Older than the last change applied.".

   Task 3 tests `cancel before new fails, then retry applies` and `stale modification is ignored`.
3. **Payloads our schema can't hold:** an unmapped room or rate, more than 5 rooms, more than 30 nights, more than 20 adults, a non-INR currency, a missing guest name. The event is stored `failed` with a readable outcome and the webhook still answers 200. Never a 500 that makes the provider retry forever (Task 5 test `unmappable events are stored as failed, not 500`).
4. **A bulk edit touching hundreds of dates** (for example a 365-day rate change): it merges into **one** pending sync row per connection, action and rate plan, with the date range widened. Not one row per date (Task 2 test `bulk rate edit coalesces into one pending row`).
5. **The channel manager down for hours:**
   - rows back off (`next_attempt_at` grows: 1, 2, 4 … capped at 60 minutes);
   - after 8 failures they stop at `failed` until staff retry;
   - two workers running at once never send the same row twice;
   - guest checkout is unaffected.

   Task 6 tests `failed pushes back off and stop after 8` and `concurrent workers claim disjoint rows`.

---

### Task 1: OTA tables, booking columns and access rules

**Files:**
- Modify: `docs/architecture/roles-and-permissions.md` (§5 rows, the Phase 6 functions list, §7 `/api/ota/worker`, §8 actions)
- Create: `supabase/migrations/20261217000001_ota.sql`
- Create: `supabase/tests/database/ota.test.sql`
- Modify: `src/types/database.ts` (regenerated)

**Interfaces:**
- Produces:
  - `ota_connections`: `id`, `provider text` (`^[a-z][a-z0-9_]{1,30}$`), `name text` (1–80), `property_external_id text` (1–100), `status text` (`active|paused`), `secret_reference text`, `last_sync_at timestamptz`, timestamps. Unique `(provider, property_external_id)`.
  - `ota_mappings`: `id`, `connection_id`, `room_type_id`, `rate_plan_id`, `external_room_id` (1–100), `external_rate_id` (1–100). Unique `(connection_id, rate_plan_id)` and `(connection_id, external_room_id, external_rate_id)`. A trigger rejects a `rate_plan_id` that doesn't belong to `room_type_id` (`Rate plan does not belong to this room type.`).
  - `ota_events`: `id`, `connection_id`, `external_event_id` (1–200), `event_type text`, `payload jsonb`, `processing_status` (`received|processed|ignored|failed`), `outcome text` (≤200), `attempts int default 0`, `booking_id`, `received_at`, `processed_at`. Unique `(connection_id, external_event_id)`.
  - `ota_sync_logs`: `id`, `connection_id`, `action` (`availability|rates`), `room_type_id`, `rate_plan_id` (null for `availability`), `date_from`, `date_to`, `status` (`pending|sending|sent|failed`), `retry_count int default 0`, `next_attempt_at timestamptz default now()`, `request_summary jsonb`, `response_summary text` (≤500), timestamps.
  - On `bookings`:
    - columns `ota_connection_id uuid`, `external_reservation_id text` (≤200), `ota_payment_model text` (`ota_collect|pay_at_property`), `ota_last_event_at timestamptz`, `overbooked boolean not null default false`;
    - unique `(ota_connection_id, external_reservation_id)`;
    - check: the three OTA columns are all null or all set.
  - `booking_sources` row `('ota_other', 'Other OTA')`.

- [ ] **Step 1: Add the rows to `roles-and-permissions.md` first.**
  - §5 already has the four OTA tables. Add the new `bookings` OTA columns ("written by `ota_apply_reservation` only").
  - List the Phase 6 functions with their access: `ota_apply_reservation`, `ota_claim_sync_batch`, `ota_finish_sync`, `ota_sync_payload` (`service_role`); `ota_retry` (`ota.sync`); `ota_request_full_sync` (`ota.sync`).
  - §7: add `POST /api/ota/worker` (shared secret header `x-ota-worker-secret`).
  - §8: add the audit actions from Global Constraints.

- [ ] **Step 2: Write the failing pgTAP tests in `supabase/tests/database/ota.test.sql`**
  - `ota.view` (manager) can select all four tables but **not** `ota_connections.secret_reference` (`throws_ok`, 42501).
  - A front desk user selects 0 rows from every OTA table.
  - Only `ota.manage` (admin) can insert, update or delete `ota_connections` and `ota_mappings`. A manager's insert throws 42501.
  - `authenticated` cannot insert into `ota_events` or `ota_sync_logs`.
  - A second `(connection_id, external_event_id)` throws 23505.
  - A mapping with a rate plan of another room type throws `Rate plan does not belong to this room type.`
  - A booking with `ota_connection_id` set but `external_reservation_id` null fails the check (23514).

- [ ] **Step 3: Run** `npx supabase db reset && npm run test:db`. Expected: `ota.test.sql` FAIL (relations don't exist); the rest PASS.

- [ ] **Step 4: Write `20261217000001_ota.sql`.**
  - Contents: the tables, constraints, indexes `(processing_status) where processing_status = 'failed'` and `(status, next_attempt_at)`, the `set_updated_at` triggers, RLS policies using `public.has_permission(...)` as in earlier phases, column-level `revoke select (secret_reference) on ota_connections from authenticated`, and the source row.

- [ ] **Step 5: Run** `npx supabase db reset && npm run test:db`. Expected: all PASS. Then `npx supabase gen types typescript --local > src/types/database.ts` and `npm run typecheck` (PASS).

- [ ] **Step 6: Commit** `git commit -m "add OTA connection, mapping, event and sync tables"`

### Task 2: Outbound sync queue (triggers, claim, finish, payload)

**Files:**
- Create: `supabase/migrations/20261217000002_ota_sync_queue.sql`
- Create: `supabase/tests/database/ota_sync_queue.test.sql`

**Interfaces:**
- Consumes: Task 1 tables; `private.available_rooms(room_type_id, date)`, `private.resort_today()`.
- Produces:
  - `private.queue_ota_sync(p_action text, p_room_type_id uuid, p_rate_plan_id uuid, p_from date, p_to date) returns void`. For each `active` connection with a mapping for that room type (and rate plan, for `rates`), it upserts the single `pending` row for `(connection_id, action, room_type_id, coalesce(rate_plan_id))`, widening `date_from`/`date_to` with least/greatest. It does this through a partial unique index `where status = 'pending'`. Dates are clamped to `[resort_today, resort_today + 365]`, and it does nothing if the range is empty after clamping.
  - Triggers:
    - `availability` is queued from:
      - `booking_nights` insert and delete;
      - `bookings` update of `status`, for the booking's nights;
      - `inventory_holds` update of `released_at`;
      - `daily_inventory` insert and update.
    - `rates` is queued from `daily_rates` insert and update, for the edited range. A statement-level trigger with transition tables makes one call per statement, not per row.
  - `public.ota_claim_sync_batch(p_limit int) returns setof public.ota_sync_logs`: selects `pending` rows with `next_attempt_at <= now()`, ordered by `next_attempt_at`, `for update skip locked`, sets them to `sending` and returns them.
  - `public.ota_finish_sync(p_id uuid, p_ok boolean, p_retryable boolean, p_response text) returns void`:
    - ok → `sent`, plus the connection's `last_sync_at = now()`;
    - not ok and retryable and `retry_count < 8` → `pending`, `retry_count + 1`, `next_attempt_at = now() + least(2^retry_count, 60) minutes`;
    - otherwise → `failed`.
  - `public.ota_sync_payload(p_id uuid) returns jsonb`: `{ action, connectionId, propertyExternalId, mappings: [{externalRoomId, externalRateId}], days: [{ date, available? , priceMinor?, minStay?, closedToArrival?, stopSell? }] }`. It is computed when called. `available` is `greatest(available_rooms, 0)`.
  - `public.ota_request_full_sync(p_connection_id uuid) returns int`: needs `ota.sync`; queues both actions for every mapping across the full horizon and returns the number of pending rows.

- [ ] **Step 1: Write the failing pgTAP tests.**
  - A website hold on a mapped room type creates one `pending` `availability` row covering its nights.
  - An unmapped room type creates no row.
  - A paused connection creates no row.
  - `bulk rate edit coalesces into one pending row`: updating 365 `daily_rates` rows in one statement leaves exactly 1 pending `rates` row, spanning the whole range.
  - Two separate edits (dates 10–12, then 20–25) give 1 row spanning 10–25.
  - `expire_holds()` releasing a hold queues `availability`.
  - Claim returns at most `p_limit` rows and marks them `sending`. A second claim in the same test does not return them.
  - Finish: retryable failures give `next_attempt_at` steps of 1, 2, 4 minutes. The 9th failure leaves `failed`.
  - `ota_sync_payload` gives `available = 0` (not negative) for an overbooked night.
  - `ota_request_full_sync` as front desk throws 42501.

- [ ] **Step 2: Run** `npm run test:db`. Expected: the new file FAILS.

- [ ] **Step 3: Write `20261217000002_ota_sync_queue.sql`** with the functions and triggers above.

- [ ] **Step 4: Run** `npx supabase db reset && npm run test:db`. Expected: all PASS, including the Phase 4–5 booking tests, which check that the triggers did not change booking behaviour.

- [ ] **Step 5: Commit** `git commit -m "queue OTA availability and rate pushes from booking, inventory and rate changes"`

### Task 3: Applying an OTA reservation (new, modified, cancelled)

**Files:**
- Create: `supabase/migrations/20261217000003_ota_reservations.sql`
- Create: `supabase/tests/database/ota_reservations.test.sql`

**Interfaces:**
- Consumes: Task 1 columns; `private.lock_nights`, `private.new_booking_reference`, `private.available_rooms`.
- Produces: `public.ota_apply_reservation(p_event_id uuid) returns table (status text, outcome text, booking_id uuid)`. It reads the stored `ota_events` row; its payload is the internal format (Task 4's `OtaReservationEvent`, written by the service). It sets the event's `processing_status`, `outcome`, `attempts + 1`, `processed_at` and `booking_id`, and returns them.
  - **Mapping:** `(connection_id, externalRoomId, externalRateId)` → `ota_mappings`. Missing → `failed`, "Room or rate not mapped: {room}/{rate}."
  - **`new`:**
    - If a booking with this `(connection, externalReservationId)` exists → `ignored`, "Already imported."
    - Otherwise:
      - lock the nights;
      - insert the booking: `status confirmed`, `confirmed_at now()`, source from `channel`, `customer_id null`, guest fields, the OTA amounts (`subtotal = total − tax`), `ota_payment_model`, `ota_last_event_at = occurredAt`;
      - insert `booking_nights`, splitting `totalMinor` and `taxMinor` evenly, with the remainder on the last night;
      - set `overbooked = true` if any night's `available_rooms` (counted before this booking) `< rooms`;
      - result `processed`, "Imported as {reference}." with " Overbooked: check availability." appended when flagged.
  - **`modified`:**
    - booking missing → `failed`, "Reservation not found yet.";
    - `occurredAt <= ota_last_event_at` → `ignored`, "Older than the last change applied.";
    - booking `cancelled` → `failed`, "Reservation is cancelled.";
    - otherwise lock the old and new nights, replace the nights, dates, party, rooms and amounts, and recompute `overbooked`. Result `processed`, "Updated {reference}."
  - **`cancelled`:**
    - booking missing → `failed`, "Reservation not found yet.";
    - already `cancelled` → `ignored`, "Already cancelled.";
    - otherwise `status cancelled`, `cancelled_at now()`, `cancel_reason 'Cancelled on {source name}'`, `ota_last_event_at`. Result `processed`, "Cancelled {reference}."
  - Values the booking checks would reject (rooms > 5, nights > 30, adults > 20, non-INR) → `failed` with a readable outcome. A check violation must never escape as an exception.

- [ ] **Step 1: Write the failing pgTAP tests.** Insert `ota_events` rows directly with internal-format payloads.
  - `new` creates 1 confirmed booking with the right reference format, source, nights and amounts. With `totalMinor 1000001, taxMinor 0` over 3 nights, the nights' `price_minor` are `333333, 333333, 333335`.
  - Applying the same event twice gives `ignored` "Already imported.", with still 1 booking.
  - `sold-out dates still import, flagged overbooked`: with `total_rooms = 1` and a website booking holding it, an OTA `new` gives `processed`, `overbooked = true`, and the outcome ending " Overbooked: check availability."
  - A modification moving the dates releases the old nights (old dates are available again) and takes the new ones.
  - `stale modification is ignored`.
  - `cancel before new fails, then retry applies`: the cancel event is `failed` "Reservation not found yet."; after the `new` is applied, re-applying the cancel gives `processed`.
  - A cancellation frees inventory: `available_rooms` is back up.
  - An unmapped room gives `failed` with "Room or rate not mapped: R9/P9."
  - `rooms: 6` gives `failed` "OTA reservation has 6 rooms; at most 5 are supported."
  - `currency: 'USD'` gives `failed` "Currency USD is not supported."
  - `authenticated` cannot execute the function (42501).

- [ ] **Step 2: Run** `npm run test:db`. Expected: the new file FAILS.

- [ ] **Step 3: Write `20261217000003_ota_reservations.sql`.**

- [ ] **Step 4: Run** `npx supabase db reset && npm run test:db`. Expected: all PASS. Regenerate types (`npx supabase gen types typescript --local > src/types/database.ts`).

- [ ] **Step 5: Commit** `git commit -m "import OTA reservations, modifications and cancellations exactly once"`

### Task 4: Adapter interface, internal format and the fake channel manager

**Files:**
- Create: `src/services/ota/ota-adapter.interface.ts`, `src/services/ota/reservation-schema.ts`, `src/services/ota/fake.adapter.ts`, `src/services/ota/adapters.ts`, `src/services/ota/ota-errors.ts`
- Create: `tests/unit/ota-reservation-schema.test.ts`, `tests/unit/ota-adapter-contract.ts` (shared contract suite), `tests/unit/ota-fake-adapter.test.ts`

**Interfaces:**
- Produces:
  - `reservation-schema.ts`: `otaReservationEventSchema` (Zod) and `type OtaReservationEvent = { externalEventId: string; kind: "new" | "modified" | "cancelled"; externalReservationId: string; channel: "booking_com" | "agoda" | "expedia" | "makemytrip" | "ota_other"; occurredAt: string /* ISO */; externalRoomId: string; externalRateId: string; checkIn: string; checkOut: string /* YYYY-MM-DD */; rooms: number; adults: number; children: number; guest: { name: string; email: string | null; phone: string | null }; totalMinor: number; taxMinor: number; currency: string; paymentModel: "ota_collect" | "pay_at_property" }`. The schema checks shapes and types only (non-empty strings ≤200, integers ≥0, ISO dates). Business limits (5 rooms, 30 nights, INR) stay in Task 3, so they come back as readable outcomes.
  - `ota-adapter.interface.ts`: `type OtaSyncPayload` (the jsonb of Task 2's `ota_sync_payload`) and
    ```ts
    export interface ChannelManagerAdapter {
      provider: string;
      /** Reads the property ID so the connection (and its secret) can be found; no side effects. */
      propertyIdFrom(rawBody: string): string | null;
      webhookSignatureOk(rawBody: string, headers: Headers, secret: string): boolean;
      /** Provider payload → internal events. Non-reservation events (pings) → []. Throws OtaPayloadError. */
      parseEvents(rawBody: string): OtaReservationEvent[];
      push(payload: OtaSyncPayload, conn: { propertyExternalId: string; secret: string }):
        Promise<{ ok: true; summary: string } | { ok: false; retryable: boolean; summary: string }>;
    }
    ```
  - `ota-errors.ts`: `OtaPayloadError`, `OtaConfigError`.
  - `adapters.ts`: `adapterFor(provider: string): ChannelManagerAdapter` (throws `OtaConfigError("Unknown channel manager: x")`) and `connectionSecret(ref: string): string`. The latter rejects refs that don't match `^OTA_[A-Z0-9_]{1,60}$`, and throws `OtaConfigError("Secret OTA_X is not set.")` when the value is empty.
  - `fake.adapter.ts`:
    - Body `{ propertyId, events: OtaReservationEvent[] }`.
    - Header `x-ota-signature` = hex HMAC-SHA256 of the raw body with the secret, compared with `timingSafeEqual` (as `src/services/payments/signatures.ts`).
    - `push` returns `{ ok: false, retryable: true, summary: "fake: channel manager unavailable" }` when any mapping's `externalRoomId` starts with `fail-`, and `{ ok: false, retryable: false, summary: "fake: rejected" }` when it starts with `reject-`. Otherwise it returns `{ ok: true, summary: "fake: {n} days" }`.
    - Refused in production (Global Constraints).

- [ ] **Step 1: Write the failing tests.**
  - The schema accepts a full valid event and rejects `kind: "updated"`, a negative `totalMinor` and an empty `externalReservationId`.
  - `ota-adapter-contract.ts` exports `runAdapterContract(name, makeAdapter, sign: (body, secret) => Headers, sampleBody: string)`. Its tests:
    - signature ok/forged/missing;
    - `propertyIdFrom` on garbage → null;
    - `parseEvents` on garbage throws `OtaPayloadError`;
    - every parsed event satisfies `otaReservationEventSchema`.
  - The fake adapter test calls `runAdapterContract`, plus the `fail-` and `reject-` push results.
  - With `VERCEL_ENV=production`, `adapterFor("fake")` throws.
  - `connectionSecret("OTA_X; rm")` and `connectionSecret("PATH")` throw.

- [ ] **Step 2: Run** `npx vitest run tests/unit/ota-*.test.ts`. Expected: FAIL (modules missing).

- [ ] **Step 3: Implement** the files above.

- [ ] **Step 4: Run** `npm test`. Expected: all PASS.

- [ ] **Step 5: Commit** `git commit -m "add the OTA adapter interface, internal reservation format and fake channel manager"`

### Task 5: Inbound webhook and event processing

**Files:**
- Create: `src/services/ota/webhook-processor.service.ts`, `src/app/api/ota/webhook/[provider]/route.ts`
- Create: `tests/e2e/helpers/ota.ts`, `tests/e2e/ota-webhook.spec.ts`

**Interfaces:**
- Consumes: Task 4 `adapterFor`, `connectionSecret`, `otaReservationEventSchema`; Task 3 `ota_apply_reservation`.
- Produces:
  - `handleOtaWebhook(provider: string, rawBody: string, headers: Headers): Promise<{ status: number; body: { received: number; results: { externalEventId: string; status: string; outcome: string }[] } | { error: string } }>`. It works as follows:
    - unknown provider → 404;
    - `propertyIdFrom` null → 400 `{ error: "Unreadable payload." }`;
    - no `active` connection for `(provider, propertyId)` → 404;
    - bad signature → 401;
    - `parseEvents` throws → 400;
    - otherwise insert each event (`on conflict do nothing`; a duplicate reports `{ status: "duplicate" }`) and apply it with `ota_apply_reservation` (admin client);
    - always 200 once events are stored.
  - `applyOtaEvent(eventId: string)`, reused by Task 7's retry.
  - The route reads `request.text()` first and returns `NO_STORE` JSON. Its path is already excluded from the proxy matcher (`api/ota/webhook`).
  - Helpers in `tests/e2e/helpers/ota.ts`:
    - `createTestConnection({ provider: "fake", secretRef: "OTA_FAKE_SECRET" })`, which needs `OTA_FAKE_SECRET` in `.env.docker.local`;
    - `mapRoom(conn, roomTypeId, ratePlanId, extRoom, extRate)`;
    - `otaEvent(partial)`;
    - `sendOtaWebhook(request, conn, events)`.

- [ ] **Step 1: Write the failing e2e tests (`ota-webhook.spec.ts`).**
  - A signed `new` gives 200, the booking is confirmed with source "Booking.com", and `GET /api/availability` for those dates shows one room fewer.
  - The same body sent 5 times concurrently gives 1 booking; the responses show 1 `processed` and the rest `duplicate` or `ignored`.
  - `new` → `modified` (new dates) → `cancelled` all apply; afterwards the booking is cancelled and both date ranges are fully available.
  - A forged signature gives 401 and nothing is stored.
  - An unknown property gives 404.
  - `unmappable events are stored as failed, not 500`: an unmapped room and `rooms: 6` in one body give 200, both stored `failed` with the Task 3 outcomes.
  - A ping body (`events: []`) gives 200 `{ received: 0 }`.

- [ ] **Step 2: Run** `npx playwright test tests/e2e/ota-webhook.spec.ts`. Expected: FAIL (404 route).

- [ ] **Step 3: Implement** the service and route.

- [ ] **Step 4: Run** the spec. Expected: PASS. Then `npm test` and `npm run typecheck`: PASS.

- [ ] **Step 5: Commit** `git commit -m "receive OTA reservation webhooks through the channel manager adapter"`

### Task 6: Outbound worker, manual sync route and the cron schedule

**Files:**
- Create: `src/services/ota/sync-worker.service.ts`, `src/app/api/ota/worker/route.ts`, `src/app/api/admin/ota/sync/route.ts`
- Create: `supabase/migrations/20261217000004_ota_worker_cron.sql`
- Modify: `src/lib/env.server.ts` (`otaWorkerSecret(): string` reads `OTA_WORKER_SECRET`, at least 32 characters, required in production), `.env.example`
- Create: `tests/e2e/ota-sync.spec.ts`, `tests/unit/ota-sync-worker.test.ts`

**Interfaces:**
- Consumes: Task 2 `ota_claim_sync_batch`, `ota_sync_payload`, `ota_finish_sync`, `ota_request_full_sync`; Task 4 adapters.
- Produces:
  - `runSyncBatch(limit = 20): Promise<{ claimed: number; sent: number; retrying: number; failed: number }>`. For each claimed row it builds the payload, calls `adapterFor(conn.provider).push(...)`, then `ota_finish_sync`. An exception from `push` counts as retryable, with the summary `providerFailureLog`-style: the error name only, never a message containing secrets.
  - `POST /api/ota/worker`: header `x-ota-worker-secret` compared with `timingSafeEqual`; wrong or missing → 401; otherwise `runSyncBatch()` → 200 JSON.
  - `POST /api/admin/ota/sync` body `{ connectionId }`: needs `ota.sync` (401 signed out, 403 without); calls `ota_request_full_sync`, audits `ota.sync_requested`, then runs one batch; → 200 `{ queued, ...batch }`.
  - Migration:
    - `create extension if not exists pg_net`;
    - `private.kick_ota_worker()` reads Vault secrets `ota_worker_url` and `ota_worker_secret`. If either is missing it returns without doing anything, which is the case locally and in tests. Otherwise it calls `net.http_post(url, headers => {x-ota-worker-secret})`;
    - `cron.schedule('ota-sync-worker', '* * * * *', 'select private.kick_ota_worker()')`.

- [ ] **Step 1: Write the failing tests.**
  - Unit: `runSyncBatch` with a stub DB and adapter maps `ok`, `retryable`, `non-retryable` and `throws` to the right `ota_finish_sync` arguments.
  - e2e (`ota-sync.spec.ts`):
    - after a website booking on a mapped room type, calling the worker gives a `sent` row whose `request_summary` covers the booking's nights with the reduced `available`;
    - the worker without the header gives 401;
    - `failed pushes back off and stop after 8`: with a `fail-` mapping, run the worker and set `next_attempt_at = now()` in the test between runs; after 9 runs the row is `failed` with `retry_count = 8`;
    - `concurrent workers claim disjoint rows`: 3 parallel worker calls against 30 pending rows send each row exactly once (the sum of `sent` is 30);
    - `/api/admin/ota/sync` as front desk gives 403, as manager gives 200 plus an audit row `ota.sync_requested`.

- [ ] **Step 2: Run** the unit and e2e files. Expected: FAIL.

- [ ] **Step 3: Implement.** Add `OTA_WORKER_SECRET` and `OTA_FAKE_SECRET` to `.env.example` (empty) and `.env.docker.local` (test values).

- [ ] **Step 4: Run** `npm test`, the OTA e2e specs and `npm run test:db`. Expected: PASS.

- [ ] **Step 5: Commit** `git commit -m "push availability and rates to the channel manager from a retrying worker"`

### Task 7: Admin OTA screens

**Files:**
- Create: `src/services/ota/staff-ota.service.ts`, `src/app/admin/(panel)/ota/page.tsx`, `src/app/admin/(panel)/ota/actions.ts`, `src/components/admin/ota/connections-table.tsx`, `src/components/admin/ota/connection-form.tsx`, `src/components/admin/ota/mappings-table.tsx`, `src/components/admin/ota/events-table.tsx`, `src/components/admin/ota/sync-log-table.tsx`
- Create: `supabase/migrations/20261217000005_ota_retry.sql` (`public.ota_retry(p_kind text, p_id uuid) returns text`: needs `ota.sync`; an event goes back to `received` and is then re-applied by the service; a sync row goes to `pending`, `retry_count 0`, `next_attempt_at now()`)
- Modify: `src/components/admin/admin-sidebar.tsx` (OTA `href: "/admin/ota"`)
- Create: `tests/e2e/ota-admin.spec.ts`

**Interfaces:**
- Consumes: Tasks 2, 3 and 5 (`applyOtaEvent`), Task 6 (`runSyncBatch`).
- Produces:
  - The `/admin/ota` page, with tabs:
    - **Connections:** name, provider, property ID, status, last sync, "Sync now".
    - **Mappings:** room type and rate plan → external room and rate.
    - **Events:** received time, type, reservation, status, outcome, "Retry" on `failed`.
    - **Sync log:** action, room type/plan, dates, status, retries, response, "Retry" on `failed`.
    - Each tab has a "Needs attention (n)" filter over failed events, failed syncs and bookings with `overbooked = true`.
  - Who sees what:
    - **Connections and mappings:** the forms show only with `ota.manage`. The secret field is the **environment variable name** ("Secret name, e.g. OTA_STAAH_SECRET") and its value is never shown.
    - **"Sync now" and "Retry":** shown only with `ota.sync`.
    - **Front desk:** the page redirects to `/admin/dashboard?error=forbidden` (`requirePagePermission("ota.view")`).
  - Copy:
    - "Sync queued: {n} updates.";
    - "Event applied: {outcome}";
    - "Retry queued.";
    - "This mapping already exists.";
    - "Secret name must look like OTA_EXAMPLE_SECRET."

- [ ] **Step 1: Write the failing e2e tests.**
  - An admin creates a connection and a mapping, and audit rows `ota.connection_created` and `ota.mapping_created` exist.
  - A manager sees the tables but no connection or mapping forms.
  - Front desk is redirected.
  - A failed "cancel before new" event shows in Events with "Reservation not found yet."; after the `new` arrives, "Retry" shows "Event applied: Cancelled KR-…".
  - A failed sync row shows "Retry"; after the mapping is fixed, retrying and running the worker shows `sent`.
  - "Sync now" shows "Sync queued:".
  - The secret value never appears in the page HTML: `page.content()` does not contain the `OTA_FAKE_SECRET` value.

- [ ] **Step 2: Run** `npx playwright test tests/e2e/ota-admin.spec.ts`. Expected: FAIL.

- [ ] **Step 3: Implement** (database first: the `ota_retry` migration with a pgTAP case for its permission check).

- [ ] **Step 4: Run** the spec, `npm run test:db` and `npm test`. Expected: PASS.

- [ ] **Step 5: Commit** `git commit -m "add the admin OTA page: connections, mappings, events and sync log with retry"`

### Task 8: OTA bookings across the admin, and docs

**Files:**
- Modify: the booking detail page and bookings list (source shows the OTA name; detail shows "OTA reservation {external id} · Paid to {OTA} / Pay at property"; an "Overbooked" badge), `src/services/bookings/*` views (select the new columns), and the dashboard (count of overbooked upcoming stays, linking to `/admin/ota?view=attention`)
- Modify: `README.md` ("What works now (Phases 1–6)", an OTA section: connecting a channel manager, secrets as env names, Vault `ota_worker_url` and `ota_worker_secret`), `docs/superpowers/plans/2026-12-12-kovalamresort-roadmap.md` (Phase 6 "As built")
- Create: `tests/e2e/ota-bookings-admin.spec.ts`

**Interfaces:**
- Consumes: Task 1 columns; Task 5 helpers.

- [ ] **Step 1: Write the failing e2e tests.**
  - An imported OTA booking shows "Booking.com" in the list and "OTA reservation BC-123 · Paid to Booking.com" on the detail page.
  - An overbooked import shows the "Overbooked" badge and increases the dashboard count.
  - An OTA booking has **no** Razorpay payment panel actions (no "Check with Razorpay", no "Refund").
  - Staff "Cancel" on an OTA booking shows "Cancel this on Booking.com: OTA bookings are changed by the channel manager." and does not cancel it.

- [ ] **Step 2: Run.** Expected: FAIL.

- [ ] **Step 3: Implement.** The staff cancel action refuses when `ota_connection_id is not null`.

- [ ] **Step 4: Run the full gate.** `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:db`, `npx playwright test`, `npm run build`. Expected: all PASS.

- [ ] **Step 5: Commit** `git commit -m "show OTA bookings, overbooking and OTA payment terms in the admin; document Phase 6"`

### Task 9: The chosen channel manager's adapter (BLOCKED on the owner's answer)

Start only when the owner has named the channel manager and its **API documentation and sandbox credentials** are in hand (spec §6: "Ask for API documentation, sandbox/test access, authentication method, webhook/event documentation, rate limits, retry rules…"). Write a short addendum plan for it then; the outline is below.

**Files:**
- Create: `src/services/ota/<provider>.adapter.ts`, `tests/unit/ota-<provider>-adapter.test.ts`, fixtures under `tests/unit/fixtures/ota/<provider>/` copied from the provider's documented sample payloads
- Modify: `src/services/ota/adapters.ts` (register it)

**Interfaces:**
- Consumes: `ChannelManagerAdapter`, `runAdapterContract` (Task 4).

- [ ] **Step 1:** Write `ota-<provider>-adapter.test.ts`. It calls `runAdapterContract` and adds one fixture test per documented payload: new, modified, cancelled, a multi-room reservation and a ping. Each checks the exact `OtaReservationEvent` produced. Rate limits from the provider docs become `retryable: true` on HTTP 429 or 5xx, and `false` on other 4xx.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement with `fetch` and `node:crypto` only (no SDK, as Phase 5).
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** **Acceptance in the provider sandbox, on staging:**
  1. Create the connection with the secret name in Vercel env, and map every room type and plan.
  2. Run "Sync now" and confirm availability and rates in the sandbox extranet.
  3. Make a sandbox reservation; it appears confirmed here.
  4. Modify and cancel it; the changes apply here.
  5. Make a website booking; availability drops in the sandbox within 2 minutes.
- [ ] **Step 6:** Commit `git commit -m "connect <provider> through the OTA adapter"`

## Self-review

- **Spec coverage:**
  - §6:
    - one channel manager → Task 9;
    - docs and sandbox → Task 9 gate;
    - mappings → Tasks 1 and 7;
    - one internal format → Task 4;
    - idempotency by provider reservation and event ID → Tasks 1, 3 and 5;
    - every event and sync logged → Tasks 1, 2 and 5;
    - queue and retry, never blocking checkout → Tasks 2 and 6;
    - no scraping → Global Constraints.
  - §7 tables → Task 1. §8 routes and service files → Tasks 4–6.
  - §10:
    - secrets server-only → Global Constraints and Task 4;
    - sync failures visible → Task 7.
  - §13:
    - duplicate OTA webhooks → Tasks 3 and 5;
    - cancellations and modifications → Tasks 3 and 5;
    - sync failure visible and retryable → Tasks 6 and 7.
  - Roadmap acceptance (sandbox) → Task 9 Step 5.
- **Types:**
  - `OtaReservationEvent` is defined once (Task 4) and is the payload Task 3 reads.
  - `OtaSyncPayload` is the jsonb of `ota_sync_payload` (Task 2), consumed by `push` (Task 4) and `runSyncBatch` (Task 6).
  - `applyOtaEvent` (Task 5) is reused by Task 7.
- **Review Focus:** all five items have named tests in Tasks 2, 3, 5 and 6.
