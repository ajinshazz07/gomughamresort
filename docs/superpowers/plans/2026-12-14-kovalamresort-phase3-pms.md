# KovalamResort Phase 3 — Rooms, Rates, Inventory and Guests Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Managers set up room types, physical rooms, rate plans, nightly prices, closures and out-of-order dates, and see availability that is calculated (never typed in). The public site shows active room types, and `/api/availability` returns correct prices for any stay.

**Architecture:** Availability and prices are calculated by Postgres functions, so one piece of code decides them for the admin calendar now and for the booking engine in Phase 4. `daily_inventory` and `daily_rates` hold only what staff set. A date with no inventory row uses the number of physical rooms of that type. A date with no rate row is not sellable. Admin screens use server actions (as in Phase 2), and public reads are cached with the tag `rooms`.

**Tech Stack:** As Phases 1–2 — Next.js 16.5 (Cache Components on), Supabase, Zod, React Hook Form, shadcn/ui (Base UI), Vitest, Playwright, pgTAP.

**Spec:** `/Users/ajinsha/Downloads/KovalamResort_Full_System_Design.pdf` §7 (tables, "Inventory design", "Availability formula"), §8, §10, §12 Phase 3, §13; and `docs/architecture/roles-and-permissions.md` §5 Phase 3 rows, the Phase 3 functions under §5, §7 and §8 (updated on this branch).

## Assumptions (owner answers still pending — Phase 0)

Placeholder values. Each one can be changed later in the admin panel or with one constant, without a schema change.

| Question | Assumed until the owner answers |
|---|---|
| Room types and counts | Seed: Deluxe Sea View ×6 (2 adults + 1 child, max 3), Garden Cottage ×4 (2 + 2, max 4), Family Suite ×2 (4 + 2, max 5) |
| Prices | Prices are per room per night and exclude GST. Seed: 365 days of rates, with Friday and Saturday ₹1,000 higher |
| Meal plans | Room only (EP), Breakfast (CP), Half board (MAP), Full board (AP); seed has EP and CP for each type |
| GST | Per night on the room price: price ≤ ₹7,500 → 5%; above ₹7,500 → 18% (`GST_SLABS` constant in SQL, mirrored for display only) — **confirm with the owner's accountant** |
| Extra guests and children | No extra charges in v1; the price covers up to the room type's maximum occupancy |
| Minimum stay | Checked against the arrival date's `min_stay` |
| How far ahead / longest stay | Bookable from today (Asia/Kolkata) up to 365 days ahead; stays of 1–30 nights; 1–5 rooms per search |
| Cancellation policy | Plain text per rate plan (shown to guests); the rules engine comes in Phase 4 |

## Global Constraints

- "Store money as integer minor units (for INR, paise) … do not use floating-point values for money. Store timestamps in UTC and configure the resort timezone (likely Asia/Kolkata) for display and business rules."
- "A stay from check-in to check-out uses nights: check_in <= stay_date < check_out. A room is available only if every night in the requested stay has enough remaining inventory."
- "Avoid maintaining an independently editable 'available_rooms' number that can drift out of sync."
- "If the resort has 10 Deluxe rooms, keep one room_types row and 10 rooms rows. daily_inventory tracks the number of sellable rooms of that type for each date."
- "Public website displays only published CMS pages and active room types."
- "Audit logs: Record admin changes to rates, inventory …"
- "Rate-limit login and public booking endpoints."
- "Validate all route input using a schema library such as Zod; enforce limits."
- Access rules exactly as `roles-and-permissions.md` §5 Phase 3 rows; functions `security definer` with `set search_path = ''` and the permission check inside.
- Every admin page calls `requirePagePermission(...)`; every server action calls `requirePermission(...)` itself.
- Phase 4 will add booked nights and holds: the "booked" term in the availability functions is 0 in this phase, isolated in one SQL function `private.booked_rooms(room_type_id, stay_date)` so Phase 4 replaces only that.
- Cache Components rules from Phases 1–2 apply; no `[WebServer] Error` lines in e2e output.

## Review Focus

1. **A multi-night stay with one bad night in the middle** (stop-sell, no price, or zero rooms left on night 3 of 5): the room type is left out entirely, not priced for the other nights. (Task 2 pgTAP)
2. **Check-out night and date edges:** the check-out date is never charged or counted; check-out on or before check-in, a check-in before today in **India time** (for example 00:30 IST, when UTC is still yesterday), more than 30 nights, or more than 365 days ahead are refused with a clear message. (Task 2 pgTAP, Task 7 e2e)
3. **GST at the boundary:** exactly ₹7,500.00 → 5%, ₹7,500.01 → 18%; tax is rounded to whole paise per night, and the total equals the sum of the night lines. (Task 2 pgTAP)
4. **Inventory that goes below zero:** out-of-order set higher than the total, or a negative adjustment, never shows or returns negative rooms; it shows 0 and the type is not sellable. Retiring a physical room lowers the default total. (Task 2 pgTAP, Task 6 e2e)
5. **Deactivating a room type or rate plan:** it disappears from `/rooms`, room cards and `/api/availability` straight away, while staff still see it. (Task 7 e2e)

---

## File structure

```
supabase/migrations/20261214000001_rooms_rates_inventory.sql   # tables, triggers, RLS, media_usage update, guests policy
supabase/migrations/20261214000002_availability.sql            # GST, booked_rooms, availability + calendar + guests + rate-limit functions
supabase/tests/database/rooms.test.sql                         # tables & access (§9)
supabase/tests/database/availability.test.sql                  # availability and price math
supabase/seed.sql                                              # + placeholder rooms, plans, 365 days of rates
src/lib/rooms/{money,meal-plans,date-range,schemas}.ts
src/services/rooms/{room-types,rooms}.service.ts
src/services/pricing/{rates,availability}.service.ts
src/services/inventory/inventory.service.ts
src/services/guests/guests.service.ts
src/services/rooms/public-rooms.service.ts                      # cached public reads (tag 'rooms')
src/app/admin/(panel)/{rooms,rates,inventory,guests}/...        # pages + actions
src/components/admin/{rooms,rates,inventory,guests}/...
src/app/(website)/rooms/{page.tsx,[slug]/page.tsx}
src/components/website/sections/room-cards.tsx                  # CMS section type room_cards
src/app/api/availability/route.ts
tests/unit/{money,date-range,room-schemas}.test.ts
tests/e2e/{rooms-admin,rates-admin,inventory-admin,availability-api,rooms-public,guests-admin}.spec.ts
tests/e2e/helpers/rooms.ts
```

---

### Task 1: Room, rate and inventory tables with access rules

**Files:**
- Create: `supabase/migrations/20261214000001_rooms_rates_inventory.sql`, `supabase/tests/database/rooms.test.sql`
- Modify: `src/types/database.ts` (regenerate)

**Interfaces — Produces (SQL):**
- `public.meal_plan` enum `('room_only','breakfast','half_board','full_board')`; `public.room_status` enum `('clean','dirty','out_of_order','retired')`
- `public.room_types (id uuid pk, resort_id uuid not null references resorts default (the single resort via private.default_resort_id()), name text (1–80), slug text unique (same format rule as cms slugs, ≤60), description text not null default '' (≤2000), max_adults int (1–10), max_children int (0–10), max_occupancy int (1–12), amenities text[] not null default '{}' (≤30 items, each 1–40 chars, checked by trigger or check function), sort_order int default 0, active boolean not null default false, created_at, updated_at)`, check `max_occupancy between greatest(max_adults,1) and max_adults + max_children`
- `public.room_type_images (room_type_id uuid references room_types on delete cascade, media_id uuid references media_library on delete restrict, sort_order int, primary key (room_type_id, media_id))`
- `public.rooms (id uuid pk, resort_id uuid default …, room_type_id uuid not null references room_types, room_number text (1–10), floor text (≤20) default '', status room_status not null default 'clean', notes text (≤500) default '', created_at, updated_at)`, unique `(resort_id, room_number)`
- `public.rate_plans (id uuid pk, room_type_id uuid not null references room_types, name text (1–60), meal_plan meal_plan not null default 'room_only', cancellation_policy text not null default '' (≤1000), sort_order int, active boolean not null default true, created_at, updated_at)`
- `public.daily_rates (id uuid pk, rate_plan_id uuid not null references rate_plans on delete cascade, stay_date date not null, price_minor integer not null check (price_minor between 100 and 100000000), tax_rule text not null default 'gst_hotel' check in ('gst_hotel','none'), min_stay smallint not null default 1 check (1–30), closed_to_arrival boolean not null default false, stop_sell boolean not null default false, updated_by uuid references profiles on delete set null, updated_at)`, unique `(rate_plan_id, stay_date)`
- `public.daily_inventory (id uuid pk, room_type_id uuid not null references room_types on delete cascade, stay_date date not null, total_rooms smallint null check (≥0) — null means "use the number of physical rooms", out_of_order smallint not null default 0 check (≥0), manual_adjustment smallint not null default 0 check (between -50 and 50), updated_by, updated_at)`, unique `(room_type_id, stay_date)`
- `public.booking_sources (id uuid pk, code text unique, name text)`, seeded: direct, walk_in, phone, booking_com, agoda, expedia, makemytrip
- Trigger `guard_room_update` (BEFORE UPDATE on rooms, INVOKER, Phase 1/2 trust rule via `private.is_trusted_caller()`): without `rooms.manage`, any change other than `status` (and `updated_at`), or a status change to or from `retired` → `42501`
- `public.media_usage()` replaced to also return `('room type', name)` for `room_type_images` rows
- Profiles: new policy `profiles_update_guest` — `for update to authenticated using (role = 'customer' and has_permission('guests.manage')) with check (same)`; the existing trigger still blocks `role`/`is_active` changes
- `updated_at` triggers on all new tables (reuse `private.set_updated_at()`); RLS and grants exactly per §5 (anon column grant on `rate_plans`)
- `cms_sections.section_type` check widened to include `room_cards` (used in Task 7)

- [ ] **Step 1: Write failing pgTAP tests** (`rooms.test.sql`, Phase 2 setup pattern with fixed UUIDs; roles front_desk, editor, manager, customer, anon). Assertions per §9:
  - RLS enabled on all seven tables; 7 booking sources seeded
  - anon: sees active room types only, and their images; sees active rate plans' public columns, `select created_at from rate_plans` → 42501; `daily_rates`, `daily_inventory`, `rooms`, `booking_sources` → 42501 or 0 rows
  - manager: inserts a room type, room, rate plan, daily rate, inventory row
  - editor (no `rooms.manage`): insert room type → 42501; front_desk: insert rate → 42501
  - front_desk updates a room's `status` to `dirty` → ok; changes its `room_number` → 42501; sets `retired` → 42501
  - customer sees no rooms, rates or inventory rows
  - front_desk (has `guests.manage`) updates a customer's `phone` → ok; updates a staff member's phone → 0 rows; changes a customer's role → 42501
  - checks: `max_occupancy` above adults + children refused (23514); `price_minor` 0 refused; duplicate `(rate_plan_id, stay_date)` refused (23505)
  - `media_usage()` returns a `room type` row for an image used by a room type
- [ ] **Step 2: Run** `npm run test:db` — Expected: FAIL (`relation "public.room_types" does not exist`).
- [ ] **Step 3: Write the migration.**
- [ ] **Step 4: Run** `npx supabase db reset && npm run test:db` — Expected: PASS (all phases).
- [ ] **Step 5: Regenerate types;** `npm run typecheck` passes.
- [ ] **Step 6: Commit** `git commit -m "add room, rate and inventory tables with access rules"`

---

### Task 2: Availability, price and calendar functions

**Files:**
- Create: `supabase/migrations/20261214000002_availability.sql`, `supabase/tests/database/availability.test.sql`

**Interfaces — Produces (SQL):**
- `private.resort_today() returns date` — `(now() at time zone 'Asia/Kolkata')::date`
- `private.gst_minor(price_minor integer, tax_rule text) returns integer` — immutable; `'none'` → 0; price ≤ 750000 → `round(price * 5 / 100.0)`; else `round(price * 18 / 100.0)`
- `private.booked_rooms(room_type_id uuid, stay_date date) returns integer` — returns 0 (Phase 4 replaces it)
- `private.physical_rooms(room_type_id uuid) returns integer` — rooms of that type whose status is not `retired`
- `private.available_rooms(room_type_id uuid, stay_date date) returns integer` — `greatest(0, coalesce(total_rooms, physical_rooms) - out_of_order + manual_adjustment - booked_rooms)`
- `public.inventory_calendar(p_room_type_id uuid, p_from date, p_to date) returns table (stay_date date, total_rooms int, is_default_total boolean, out_of_order int, manual_adjustment int, booked int, available int)` — definer; needs `inventory.view` (else 42501); range ≤ 93 days (else 22023)
- `public.search_availability(p_check_in date, p_check_out date, p_adults int, p_children int, p_rooms int) returns table (room_type_id uuid, room_type_name text, room_type_slug text, rate_plan_id uuid, rate_plan_name text, meal_plan meal_plan, nights int, rooms_left int, subtotal_minor bigint, tax_minor bigint, total_minor bigint)` — definer; executable by anon and authenticated. Raises `22023` with these messages: "Check-out must be after check-in.", "Check-in can't be in the past.", "Stays can be at most 30 nights.", "Bookings open up to 365 days ahead.", "Choose 1 to 5 rooms.", "Each room needs at least one adult." Returns one row per active room type × active rate plan where:
  - guests fit: `adults ≤ max_adults × rooms`, `children ≤ max_children × rooms`, `adults + children ≤ max_occupancy × rooms`
  - every night `check_in ≤ d < check_out` has `available_rooms ≥ rooms`, a `daily_rates` row, and `stop_sell = false`
  - the arrival date's rate is not `closed_to_arrival`, and `nights ≥` its `min_stay`
  - `subtotal = Σ price × rooms`, `tax = Σ gst_minor(price) × rooms`, `rooms_left = least(min available over the nights, 10)`
  - ordered by room type `sort_order`, then `total_minor`
- `public.hit_rate_limit(p_key text, p_max int, p_window_seconds int) returns boolean` — definer, `service_role` only; fixed window in `private.rate_limits (key text, window_start timestamptz, hits int, primary key (key, window_start))`; returns true when allowed; deletes windows older than one day on the way
- `public.list_guests(p_search text default '', p_page int default 1, p_id uuid default null) returns table (id uuid, full_name text, email text, phone text, created_at timestamptz, total_count bigint)` — definer; needs `guests.view`; customers only; `p_id` returns just that customer; search matches name, email or phone (case-insensitive, `%` and `_` escaped); 25 per page

- [ ] **Step 1: Write failing pgTAP tests** (`availability.test.sql`) with a fixture type of 3 physical rooms, one rate plan, and rates for 10 days from `private.resort_today() + 10`:
  - 2-night stay → one row: nights 2, subtotal = the two prices, tax 5% of each rounded, total = subtotal + tax
  - **RF#1:** stop-sell on night 3 of a 5-night stay → no row; a missing rate on night 2 → no row; `out_of_order = 3` on night 4 → no row
  - **RF#2:** check-out date's rate set to stop-sell → a stay ending that day still returns a row; check-out = check-in → 22023 "Check-out must be after check-in."; yesterday → 22023; 31 nights → 22023; check-in 366 days ahead → 22023
  - **RF#3:** price 750000 → tax 37500; price 750001 → tax 135000 (18% of 750001 = 135000.18 → 135000); tax_rule 'none' → 0
  - **RF#4:** `out_of_order = 5` with 3 rooms → `inventory_calendar` available 0 (not −2); adjustment −1 → 2; `total_rooms = 1` override → 1; retiring one room → default total 2
  - closed-to-arrival on the arrival date → no row; on a middle night → row returned
  - min stay 3 on the arrival date → 2-night stay no row, 3-night stay row
  - capacity: 3 adults in 1 Deluxe (max 2 adults) → no row; 3 adults in 2 rooms → row; 2 rooms with 1 adult → 22023
  - inactive room type or rate plan → no row
  - permissions: anon can execute `search_availability`; anon `inventory_calendar` → 42501; front_desk (inventory.view) ok; editor → 42501; `hit_rate_limit` executable by service_role only; `list_guests` for front_desk returns a seeded customer by email search, editor → 42501
  - `hit_rate_limit('t', 2, 60)` returns true, true, false
- [ ] **Step 2: Run** `npm run test:db` — Expected: FAIL (functions missing).
- [ ] **Step 3: Write the migration.**
- [ ] **Step 4: Run** `npx supabase db reset && npm run test:db` — Expected: PASS.
- [ ] **Step 5: Regenerate types; commit** `git commit -m "calculate availability, prices and the inventory calendar in the database"`

---

### Task 3: Shared rules — money, meal plans, date ranges, form schemas

**Files:**
- Create: `src/lib/rooms/money.ts`, `src/lib/rooms/meal-plans.ts`, `src/lib/rooms/date-range.ts`, `src/lib/rooms/schemas.ts`
- Test: `tests/unit/{money,date-range,room-schemas}.test.ts`

**Interfaces — Produces:**
- `formatInr(minor: number | bigint): string` → `"₹6,500"` (whole rupees) or `"₹6,500.50"` (Indian grouping: `"₹1,25,000"`); `rupeesToMinor(input: string): number | null` — accepts `"6500"`, `"6,500"`, `"6500.5"`, refuses negative, more than 2 decimals, or non-numbers
- `MEAL_PLANS` = `['room_only','breakfast','half_board','full_board'] as const`; `MEAL_PLAN_LABELS` ('Room only (EP)', 'Breakfast included (CP)', 'Half board (MAP)', 'Full board (AP)')
- `WEEKDAYS` (Mon…Sun, ISO 1–7); `expandDates(from: string, to: string, weekdays: number[]): string[]` — inclusive ISO dates (`YYYY-MM-DD`) in calendar order, filtered by ISO weekday, computed with UTC date arithmetic only (no time-zone drift); throws `RangeError` when `to < from` or more than 366 days
- `todayInResort(now?: Date): string` — the Asia/Kolkata date as `YYYY-MM-DD`
- Schemas (Zod): `roomTypeSchema { name, slug, description, maxAdults, maxChildren, maxOccupancy, amenities: string[], imageIds: uuid[], sortOrder, active }` (with the same occupancy refine as the DB: "Maximum guests must be between the adult limit and adults + children."); `roomSchema { roomTypeId, roomNumber, floor, notes }`; `roomStatusSchema`; `ratePlanSchema { roomTypeId, name, mealPlan, cancellationPolicy, sortOrder, active }`; `bulkRateSchema { ratePlanId, from, to, weekdays (≥1), price?: rupee string, minStay?, closedToArrival?: 'unchanged'|'yes'|'no', stopSell?: same }`, refined: at least one field to change ("Choose something to change."), `to ≥ from`, range ≤ 366 days; `bulkInventorySchema { roomTypeId, from, to, weekdays, totalRooms?: number | 'default', outOfOrder?, manualAdjustment? }` with the same refinements; `availabilityQuerySchema { checkIn, checkOut, adults (1–20), children (0–20), rooms (1–5) }` coercing query-string values

- [ ] **Step 1: Write failing tests.** Key cases:

```ts
expect(formatInr(650000)).toBe("₹6,500");
expect(formatInr(12500000)).toBe("₹1,25,000");
expect(formatInr(650050)).toBe("₹6,500.50");
expect(rupeesToMinor("7,500.01")).toBe(750001);
expect(rupeesToMinor("-5")).toBeNull();
expect(rupeesToMinor("1.234")).toBeNull();
expect(expandDates("2027-01-30", "2027-02-02", [1,2,3,4,5,6,7])).toEqual(["2027-01-30","2027-01-31","2027-02-01","2027-02-02"]);
expect(expandDates("2027-03-01", "2027-03-14", [5,6])).toEqual(["2027-03-05","2027-03-06","2027-03-12","2027-03-13"]);
expect(() => expandDates("2027-01-02", "2027-01-01", [1])).toThrow(RangeError);
expect(todayInResort(new Date("2027-01-01T19:00:00Z"))).toBe("2027-01-02"); // 00:30 IST
// room-schemas: occupancy refine; bulkRateSchema with nothing to change fails; weekdays [] fails
```

- [ ] **Step 2: Run** `npx vitest run tests/unit` — Expected: the new files FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npx vitest run` — Expected: all pass.
- [ ] **Step 5: Commit** `git commit -m "add money, date-range and room form rules"`

---

### Task 4: Rooms admin — room types and physical rooms

**Files:**
- Create: `src/services/rooms/room-types.service.ts`, `src/services/rooms/rooms.service.ts`, `src/app/admin/(panel)/rooms/{page.tsx,actions.ts,types/new/page.tsx,types/[id]/page.tsx}`, `src/components/admin/rooms/{room-type-form,rooms-table,room-form,room-status-select}.tsx`, `tests/e2e/helpers/rooms.ts`
- Modify: `src/components/admin/admin-sidebar.tsx` (Rooms, Rates, Inventory, Guests links)
- Test: `tests/e2e/rooms-admin.spec.ts`

**Interfaces:**
- Consumes: `roomTypeSchema`, `roomSchema` (Task 3); `MediaPicker`, `requirePagePermission`, `toActionError`, `UserFacingError`, `logAdminAction` (Phases 1–2)
- Produces:
  - `listRoomTypes(): Promise<AdminRoomType[]>` (`rooms.view`; includes inactive, physical room count); `getRoomType(id)`; `createRoomType(input)` / `updateRoomType(id, input)` (`rooms.manage`; image list replaced in order; duplicate slug → "Another room type already uses that address."; audit `room_type.created` / `room_type.updated` with changed field names)
  - `listRooms(): Promise<AdminRoom[]>` (`rooms.view`); `createRoom(input)`, `updateRoom(id, input)` (`rooms.manage`; duplicate number → "Room number already exists."); `setRoomStatus(id, status)` (`rooms.status`; `retired` needs `rooms.manage`)
  - Room type actions call `updateTag('rooms')`; room actions call `refresh()` (and `updateTag('rooms')` when retiring/un-retiring, since it changes default inventory)
  - e2e helper `createTestRoomType(input?: Partial<…>): Promise<{ id; slug; ratePlanId }>` — service-role insert of an active room type with N physical rooms, one active rate plan and rates for a date range; `setTestRates(ratePlanId, from, to, priceMinor, extra?)`
- UI: `/admin/rooms` has two parts: "Room types" (cards: name, capacity, rooms count, Active/Hidden, Edit) with "New room type" (`rooms.manage`), and "Physical rooms" (table: number, type, floor, status select, notes, Edit; "Add room"). The status select is available with `rooms.status`; other edits only with `rooms.manage`. Hint under the table: "Out of order here is for housekeeping. To stop selling rooms on certain dates, use Inventory."

- [ ] **Step 1: Write failing e2e tests** (`rooms-admin.spec.ts`):
  - manager creates "Ocean Villa <ts>" (2 adults, 1 child, max 3, amenities "Sea view, AC", one photo, active) → listed with "Active"; adds rooms `V<ts>1` and `V<ts>2` of that type → both in the table
  - max guests 4 with 2 adults + 1 child → "Maximum guests must be between the adult limit and adults + children."
  - duplicate room number → "Room number already exists."
  - front_desk sets a room's status to Dirty → saved after reload; front_desk sees no "New room type"/"Add room"/"Edit" controls
  - editor at `/admin/rooms` → its sidebar has Rooms (editor has `rooms.view`) but no Rates or Inventory; the page is read-only
  - one `room_type.created` audit row for the manager
- [ ] **Step 2: Run** `npx playwright test tests/e2e/rooms-admin.spec.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the same — Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "add rooms admin for room types and physical rooms"`

---

### Task 5: Rates admin — rate plans, rate calendar, bulk changes

**Files:**
- Create: `src/services/pricing/rates.service.ts`, `src/app/admin/(panel)/rates/{page.tsx,actions.ts}`, `src/components/admin/rates/{rate-plan-form,rate-calendar,bulk-rate-form}.tsx`
- Test: `tests/e2e/rates-admin.spec.ts`

**Interfaces:**
- Consumes: `ratePlanSchema`, `bulkRateSchema`, `expandDates`, `rupeesToMinor`, `formatInr`, `MEAL_PLAN_LABELS` (Task 3)
- Produces:
  - `listRatePlans(roomTypeId?)`, `createRatePlan`, `updateRatePlan` (`rates.manage`; audit `rate_plan.created`/`updated`)
  - `getRateMonth(ratePlanId, month: 'YYYY-MM'): Promise<{ date; priceMinor: number | null; minStay; closedToArrival; stopSell }[]>` (`rates.view`)
  - `applyBulkRates(input: BulkRateInput): Promise<{ changedDays: number }>` (`rates.manage`): expands dates, upserts rows. A day with no existing row and no price in the input is skipped (it can't be sellable without a price). One audit row `rates.bulk_updated` with `{ ratePlanId, from, to, weekdays, fields, changedDays }`
  - `clearRates(ratePlanId, from, to, weekdays)` (`rates.manage`): deletes rows (those days become not sellable); audited `rates.cleared`
  - Actions call `refresh()` only (public prices come from the uncached availability API in this phase)
- UI `/admin/rates`: choose a room type and rate plan (query string `?plan=<id>&month=YYYY-MM`), rate plan list with Add/Edit, a month grid (Mon–Sun columns; each day shows price, "Min N", "CTA", "Closed"; days with no price show "No rate"), Previous/Next month, and the bulk form: From, To, weekday checkboxes, Price (₹), Min stay, Closed to arrival (unchanged/yes/no), Stop sell (unchanged/yes/no), "Apply to N days" (N updates live), plus "Remove rates" for the range. Prices are shown and entered in rupees and stored in paise.

- [ ] **Step 1: Write failing e2e tests** (`rates-admin.spec.ts`, manager, using `createTestRoomType`):
  - set ₹6,500 for a 14-day range on all weekdays and ₹7,500 on Fri+Sat → the grid shows ₹6,500 on a Wednesday and ₹7,500 on a Friday
  - set Stop sell = yes for one date → that day shows "Closed"; set Min stay 2 for a date → shows "Min 2"
  - price "abc" → "Enter a price in rupees, like 6500."; To before From → "The end date must be on or after the start date."
  - the bulk form says "Apply to 4 days" for Fri+Sat over 14 days
  - one `rates.bulk_updated` audit row per apply
  - front_desk sees the grid but no bulk form or plan editing; editor at `/admin/rates` → forbidden redirect
- [ ] **Step 2: Run** `npx playwright test tests/e2e/rates-admin.spec.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the same — Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "add rate plans and the rate calendar with bulk changes"`

---

### Task 6: Inventory admin — calendar of calculated availability (acceptance)

**Files:**
- Create: `src/services/inventory/inventory.service.ts`, `src/app/admin/(panel)/inventory/{page.tsx,actions.ts}`, `src/components/admin/inventory/{inventory-calendar,bulk-inventory-form}.tsx`
- Test: `tests/e2e/inventory-admin.spec.ts`

**Interfaces:**
- Consumes: `bulkInventorySchema`, `expandDates` (Task 3); `inventory_calendar` (Task 2)
- Produces:
  - `getInventoryMonth(roomTypeId, month): Promise<InventoryDay[]>` via `rpc('inventory_calendar')` (`inventory.view`)
  - `applyBulkInventory(input)` (`inventory.manage`): upserts rows; `totalRooms: 'default'` sets `total_rooms = null`; a row that ends up all-default (null total, 0 out of order, 0 adjustment) is deleted; one audit row `inventory.bulk_updated` with `{ roomTypeId, from, to, weekdays, fields, changedDays }`
  - Actions call `refresh()`
- UI `/admin/inventory?type=<id>&month=YYYY-MM`: month grid per room type; each day shows **Available** large, and below it "Total 6 (default)", "Out of order 1", "Adj. −1", "Booked 0"; days with 0 available are highlighted. Bulk form: From, To, weekdays, Total rooms (unchanged / use physical rooms / number), Out of order (unchanged / number), Adjustment (unchanged / number).

- [ ] **Step 1: Write failing e2e tests** (`inventory-admin.spec.ts`, manager, room type with 3 physical rooms):
  - **acceptance (calendar half; the API half is in Task 7):** the grid shows Available 3 for every day; set Out of order 1 for days 5–7 → those days show 2; set Adjustment −2 on day 6 → 0 and highlighted
  - **RF#4:** Out of order 5 on day 9 → shows 0, not negative
  - Total rooms 1 on day 10 → 1; then "use physical rooms" → 3 again, and the inventory row is gone (service-role check)
  - retiring one physical room (Rooms page) → default days show 2
  - one `inventory.bulk_updated` audit row per apply; front_desk sees the grid without the bulk form; editor → forbidden
- [ ] **Step 2: Run** `npx playwright test tests/e2e/inventory-admin.spec.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the same — Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "add the inventory calendar with calculated availability"`

---

### Task 7: Public rooms — availability API, room pages, room cards, seed

**Files:**
- Create: `src/services/pricing/availability.service.ts`, `src/app/api/availability/route.ts`, `src/services/rooms/public-rooms.service.ts`, `src/app/(website)/rooms/page.tsx`, `src/app/(website)/rooms/[slug]/page.tsx`, `src/components/website/sections/room-cards.tsx`
- Modify: `src/lib/cms/sections.ts` (+ `room_cards`), section renderer, section editor (room cards form), `supabase/seed.sql`, `src/app/sitemap.ts` (+ `/rooms` and active room type pages)
- Test: `tests/e2e/availability-api.spec.ts`, `tests/e2e/rooms-public.spec.ts`, `tests/unit/sections.test.ts`

**Interfaces:**
- Produces:
  - `searchAvailability(query: AvailabilityQuery): Promise<AvailabilityOffer[]>` (anon client, not cached; maps `22023` errors to `UserFacingError` with the DB message)
  - `GET /api/availability?checkIn&checkOut&adults&children&rooms` → `200 { offers: [{ roomTypeId, roomTypeName, roomTypeSlug, ratePlanId, ratePlanName, mealPlan, nights, roomsLeft, subtotalMinor, taxMinor, totalMinor, currency: 'INR' }] }`; invalid input → `400 { error }`; more than 60 requests per minute per IP (first `x-forwarded-for` value, which Vercel sets itself; else `x-real-ip`; else "unknown"), counted by `hit_rate_limit('availability:<ip>', 60, 60)` through the service-role client → `429 { error: "Too many searches. Try again in a minute." }` with `Retry-After: 60`; `Cache-Control: no-store`
  - `getPublicRoomTypes()` / `getPublicRoomType(slug)` — `'use cache'`, `cacheTag('rooms')`: active types with images (`MediaItem`), capacity, amenities and active rate plans' public fields
  - `room_cards` section: `{ heading?: string (≤120), roomTypeIds: uuid[] (0–12; empty = all active types) }`; label "Room cards"; renders cards linking to `/rooms/<slug>`
- Pages: `/rooms` lists active types (photo, name, "Up to N guests", amenities); `/rooms/[slug]` shows the photo gallery, description, capacity, amenities, and meal plans with their cancellation text; inactive or unknown → 404. Both have metadata; `/rooms/[slug]` uses `instant = false` (as `/[slug]`).
- Seed (local only): the three placeholder room types (active, with rooms 101–106, 201–204, 301–302), EP and CP plans, rates for `current_date .. current_date + 364` with Fri/Sat +₹1,000; a "Rooms" page is not needed (`/rooms` is a route).

- [ ] **Step 1: Write failing tests:**
  - unit: `parseSectionContent('room_cards', { roomTypeIds: [] }).ok === true`; 13 ids → false
  - `availability-api.spec.ts` (using `createTestRoomType` with unique slug, 2 rooms, rates ₹6,000 for days 10–20):
    - 3-night stay, 2 adults, 1 room → an offer for the type with nights 3, subtotal 1800000, tax 90000, total 1890000
    - **acceptance:** after setting out-of-order 2 on day 12 via the inventory admin (signed-in manager) → the same search no longer includes the type
    - check-out = check-in → 400 "Check-out must be after check-in."; `adults=abc` → 400
    - **RF#5:** deactivate the rate plan (service role) → offer gone
    - 61 rapid requests with one unique `x-forwarded-for` value → the 61st returns 429 with `Retry-After: 60` (the unique value keeps other tests under the limit)
  - `rooms-public.spec.ts`: an active test room type appears on `/rooms` with "Up to 3 guests" and links to `/rooms/<slug>` (photo has its alt text); after the manager unticks Active in the admin → gone from `/rooms` and `/rooms/<slug>` is 404; a published CMS page with a `room_cards` section lists active types only
- [ ] **Step 2: Run** `npx vitest run tests/unit/sections.test.ts && npx playwright test tests/e2e/availability-api.spec.ts tests/e2e/rooms-public.spec.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the same — Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "add the availability API, public room pages and room cards"`

---

### Task 8: Guests admin

**Files:**
- Create: `src/services/guests/guests.service.ts`, `src/app/admin/(panel)/guests/{page.tsx,[id]/page.tsx,actions.ts}`, `src/components/admin/guests/{guest-search,guest-form}.tsx`
- Test: `tests/e2e/guests-admin.spec.ts`

**Interfaces:**
- Produces: `listGuests(search: string, page: number): Promise<{ guests: Guest[]; total: number }>` via `rpc('list_guests')` (`guests.view`); `getGuest(id)` via `rpc('list_guests', { p_id })`; `updateGuest(id, { fullName, phone })` (`guests.manage`; Phase 1 `registerSchema` rules for name and phone; audit `guest.updated` with changed field names, not values)
- UI: `/admin/guests?q=&page=` search box (name, email or phone), table (name, email, phone, joined date in IST), pagination (25 per page); `/admin/guests/<id>` with details and an edit form (only with `guests.manage`). "Bookings will appear here from Phase 4."

- [ ] **Step 1: Write failing e2e tests:** front_desk searches a new customer by part of their email → one row; opens it, changes the phone to "+91 98470 55555" → saved after reload and one `guest.updated` audit row; staff accounts never appear in the list; editor at `/admin/guests` → forbidden; a customer at `/admin/guests` → `/admin/login?error=forbidden` (Phase 1 guard)
- [ ] **Step 2: Run** `npx playwright test tests/e2e/guests-admin.spec.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the same — Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "add guest records to the admin panel"`

---

### Task 9: Phase 3 verification

**Files:** Modify `README.md` (Phase 3: what works, placeholder data, where to change prices), `docs/superpowers/plans/2026-12-12-kovalamresort-roadmap.md` (Phase 3 as built; admin uses server actions; `/api/availability` built; booked term waits for Phase 4)

- [ ] **Step 1: Run the full suite from clean:**

```bash
npx supabase db reset && npm run lint && npm run typecheck && npm test && npm run test:db && npm run test:e2e && npm run build
```
Expected: everything passes, no `[WebServer] Error` lines except the known Phase 1 dev-only redirect log.

- [ ] **Step 2: Check by hand** at 390px and desktop: `/rooms`, `/rooms/deluxe-sea-view`, `/admin/rates` and `/admin/inventory` month grids (the grids may scroll sideways inside their own box; the page itself must not overflow); `curl "localhost:3000/api/availability?checkIn=<today+7>&checkOut=<today+9>&adults=2&children=0&rooms=1"` returns three room types × two plans with prices that match the seed.
- [ ] **Step 3: Check the bundle:** `grep -r "service_role" .next/static || echo clean` — Expected: `clean`.
- [ ] **Step 4: Commit** `git commit -m "document Phase 3 and verify"`
