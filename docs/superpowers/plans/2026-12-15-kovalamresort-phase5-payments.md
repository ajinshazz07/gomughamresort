# KovalamResort Phase 5: Razorpay Payments Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A guest who has entered their details pays the full amount online with Razorpay, and the booking confirms only when the server has verified the payment. Paying twice, a webhook sent twice, or a payment that arrives late never double-confirms and never loses money. Staff see every payment, refund from the admin panel, and get a list of payments that need a person to look at them.

**Architecture:**
- **Who talks to whom.** Razorpay is reached only from the server, through a small provider interface with two implementations:
  - `razorpay`: the real REST API, using `fetch` and `node:crypto`, with no SDK;
  - `fake`: for local development and e2e tests; refused in production.
- **Where money is recorded.** All payment state is written by `security definer` Postgres functions, callable by `service_role` only. They lock the payment row and then the booking row, and check:
  - the amount, the currency and the order↔booking link;
  - that a booking moves to `confirmed` exactly once.

  The checkout callback (`/api/payments/verify`) and the webhook (`/api/payments/webhook`) both call the same function. Whichever arrives first confirms the booking; the other gets "already confirmed".
- **When the money arrives too late.** If the booking has already expired or been cancelled, the payment is recorded as paid and flagged for review. The booking is not confirmed, and staff refund it from the admin panel.

**Tech Stack:** As in Phases 1–4: Next.js 16.5 (Cache Components on), Supabase (Postgres, Auth, `pg_cron`), Zod, React Hook Form, shadcn/ui (Base UI), nodemailer, Vitest, Playwright and pgTAP. New: Razorpay Checkout (`https://checkout.razorpay.com/v1/checkout.js`, loaded only on the pay page) and the Razorpay REST API v1. **No new npm dependency.**

**Spec:**
- `/Users/ajinsha/Downloads/KovalamResort_Full_System_Design.pdf`:
  - §7 (`payments`, `refunds`);
  - §8 (`/api/payments/order`, `/verify`, `/webhook`);
  - §9 ("Booking, payment and inventory logic", "Razorpay integration");
  - §10 (secrets, webhooks);
  - §12 Phase 5;
  - §13 checklist.
- The roadmap's Phase 5 section.
- `docs/architecture/roles-and-permissions.md`, §3 (`payments.view`, `refunds.create`), §5 (`payments` and `refunds` rows) and §7 (payment routes).

## Assumptions (owner answers still pending: Phase 0)

Each is one constant or one text, changeable later without a schema change.

| Question | Assumed until the owner answers |
|---|---|
| Full payment or an advance? | **Full payment** online (`amount = bookings.total_minor`) |
| Payment window | **30 minutes** after the guest enters details (`PAYMENT_MINUTES`), replacing Phase 4's temporary 24 hours. Opening the payment adds time **once** per booking: the hold runs until at least 15 minutes after the order is created (`CHECKOUT_MINUTES`) |
| Refund rule | **Staff decide each case** (`refunds.create`: manager, admin): any amount up to what is left of the payment, with a reason. A guest can't refund themselves |
| Guest cancels | Online only while waiting for payment (unchanged). A paid booking: "Contact the resort" |
| Pay at the hotel | **Only staff-made bookings** (walk-in and phone, confirmed at once as in Phase 4). Online bookings must pay online. Staff may still confirm an online booking by hand (bank transfer, cash on arrival), but **only with a note** saying how it was paid, and it is audited |
| A failed payment | The guest can try again until the payment window ends; then the booking expires as in Phase 4 |
| Late payment (booking already expired or cancelled) | Recorded as paid, flagged **Needs attention: paid after the booking expired**. The booking stays expired, and staff refund it. No automatic re-booking |
| Currency | INR only (as Phase 4) |

## Global Constraints

- "Create orders only on the server. Keep the Razorpay key secret in server environment variables. Verify the checkout signature and webhook signature on the server. Store provider IDs and webhook event IDs to prevent duplicate processing. Refunds should be a separate tracked workflow."
- "On verified payment callback/webhook, check signature, amount, currency and order/booking relationship." "Convert hold to confirmed inventory exactly once. Use database constraints and idempotent processing." "Send confirmation only after the server has committed the confirmed booking."
- "Never trust client alone" (`/api/payments/verify`): a signature from the browser is checked, then the payment is **fetched from Razorpay** to read its real status, amount, currency and order. Nothing the browser sends about amounts is used.
- **Secrets:**
  - Secrets are `RAZORPAY_KEY_SECRET` and `RAZORPAY_WEBHOOK_SECRET`. They are server-only, never `NEXT_PUBLIC_`, never logged and never in an error message.
  - `RAZORPAY_KEY_ID` is public. It reaches the browser only as a prop of the pay page.
- Money in integer paise (`*_minor bigint`); no floats anywhere, including the Razorpay request bodies (Razorpay amounts are already in paise).
- **Payment tables:** `payments`, `refunds` and `payment_events` are written only by functions executable by `service_role`. `anon` and `authenticated` get select-only RLS as the roles doc §5 says:
  - `payments`: own via booking, or `payments.view`;
  - `refunds`: own via payment, or `payments.view`;
  - `payment_events`: `payments.view` only.
- **Database errors:** user-facing errors keep Phase 4's SQLSTATE mapping in `src/lib/bookings/errors.ts`, plus two new codes:
  - `KR004` "This payment doesn't match the booking." → 409;
  - `KR005` "That's more than is left to refund." → 409.
- **Audit:** staff payment actions are audited with `logAdminAction`. Metadata is `{reference, amount_minor}` only: no card or guest details.
  - Actions: `payment.refund_requested`, `payment.checked`, `booking.confirmed` (with `{reference, note_given: true}`).
- **Permissions:**
  - Every admin page calls `requirePagePermission(...)`, and every server action calls `requirePermission(...)`.
  - Payments need `payments.view`; refunds need `refunds.create`.
- The `fake` provider is selectable only when `NODE_ENV !== 'production'`. `serverEnv()` throws at start-up otherwise.
- Cache Components rules from Phases 1–4 apply. No `[WebServer] Error` lines in e2e output, except the known forbidden-redirect class.
- E2e tests make their own room types and run with `PAYMENT_PROVIDER=fake`. **Stop the user's dev server before a full e2e run** (it shares the local database).

## Review Focus

1. **Checkout callback and webhook at the same moment** (or the webhook first, or sent twice). Exactly one moves the booking to `confirmed`, exactly one confirmation email is sent, and the others answer "already confirmed" with 200. (Task 2 pgTAP: the function called twice; Task 4 e2e: verify and webhook in parallel, and the same webhook event id twice)
2. **The payment lands after the booking expired** (the guest paid at minute 31, after `expire_holds()` ran). The payment is stored as paid with `review_reason = 'late_payment'`, and the booking stays `expired` and does **not** take a room someone else may have booked. It shows in Admin → Payments → Needs attention. (Task 2 pgTAP, Task 6 e2e)
3. **A tampered or wrong payment:**
   - a forged signature gives 400 and changes nothing;
   - a real payment for a different order, or for a different amount or currency, never confirms and is flagged `amount_mismatch`;
   - a payment id that belongs to another guest's booking gives 404.

   (Task 3 unit, Task 2 pgTAP, Task 4 e2e)
4. **Refunding more than was paid,** by two staff at once or in two clicks. The sum of refunds that aren't failed never goes over the payment, and the second gets "That's more than is left to refund." (Task 2 pgTAP with two sessions; Task 6 e2e)
5. **The guest closes Razorpay, or the payment fails, then tries again.** The same order is reused (no second order, and no second window extension). The booking stays waiting for payment until the window ends, then expires. (Task 2 pgTAP, Task 5 e2e)

---

## File structure

```
supabase/migrations/20261216000001_payments.sql            # enums, payments, refunds, payment_events, RLS, grants
supabase/migrations/20261216000002_payment_functions.sql   # order, captured, failed, refunds, review; window changes
supabase/tests/database/payments.test.sql                  # tables & access
supabase/tests/database/payment_flow.test.sql              # confirm once, late, mismatch, refunds
src/lib/env.server.ts                                      # + PAYMENT_PROVIDER, RAZORPAY_* (server only)
src/services/payments/provider.ts                          # PaymentProvider interface + paymentProvider()
src/services/payments/razorpay.provider.ts                 # REST API v1 + signature checks
src/services/payments/fake.provider.ts                     # dev/e2e only
src/services/payments/payments.service.ts                  # startPayment, verifyCheckout, handleWebhook, refunds, recheck
src/app/api/payments/order/route.ts, verify/route.ts, webhook/route.ts
src/services/notifications/templates.ts                    # + "paid" lines in confirmed; "refunded" kind
src/app/my-bookings/[reference]/page.tsx                   # Pay now
src/components/website/booking/pay-button.tsx             # loads checkout.js (or the fake dialog)
src/app/admin/(panel)/payments/page.tsx                    # list + Needs attention
src/app/admin/(panel)/bookings/[reference]/page.tsx        # + Payments section, refund, check with Razorpay
src/app/admin/(panel)/payments/actions.ts
src/components/admin/payments/*
tests/unit/payment-*.test.ts, tests/e2e/payment-*.spec.ts, tests/e2e/helpers/payments.ts
```

---

### Task 1: Payment tables and access rules

**Files:**
- Create: `supabase/migrations/20261216000001_payments.sql`, `supabase/tests/database/payments.test.sql`
- Modify: `src/types/database.ts` (regenerate with `npx supabase gen types typescript --local`)

**Interfaces:**
- Consumes: `public.bookings`, `public.profiles`, `public.has_permission`, `private.set_updated_at()` (Phases 1–4).
- Produces:
  - `create type public.payment_status as enum ('created','paid','failed')`;
  - `create type public.refund_status as enum ('pending','processed','failed')`.
  - `public.payments`:
    - **Keys and links:** `id uuid pk`, `booking_id uuid not null → bookings`, `provider text not null check (provider in ('razorpay','fake'))`, `provider_order_id text not null unique`, `provider_payment_id text unique null`.
    - **Money:** `amount_minor bigint not null check (> 0)`, `currency text not null default 'INR' check (= 'INR')`.
    - **State:** `status payment_status not null default 'created'`, `method text null` (≤ 30, e.g. `upi`, `card`), `failure_reason text null` (≤ 300), `verified_at timestamptz null`.
    - **Review:** `review_reason text null check (in ('late_payment','amount_mismatch'))`, `reviewed_at timestamptz null`.
    - **Times:** `created_at`, `updated_at`.
    - **Indexes:** a partial unique index `payments_one_open_order (booking_id) where status = 'created'`, plus an index on `review_reason where review_reason is not null and reviewed_at is null`.
  - `public.refunds`:
    - **Columns:** `id uuid pk`, `payment_id uuid not null → payments`, `provider_refund_id text unique null`, `amount_minor bigint not null check (> 0)`, `status refund_status not null default 'pending'`, `reason text not null` (3–300), `failure_reason text null`, `created_by uuid → profiles`, `created_at`, `processed_at`.
  - `public.payment_events`:
    - **Columns:** `event_id text pk` (Razorpay `x-razorpay-event-id`), `event_type text not null`, `payment_id uuid null → payments`, `outcome text not null` (≤ 100), `received_at timestamptz default now()`.
    - **Not stored:** the payload.
  - RLS as in the Global Constraints. **No** insert/update/delete grants to `anon` or `authenticated`.

- [ ] **Step 1: Write `payments.test.sql` (failing).**
  - **Structure:** the three tables exist with RLS on, and the two enums have their labels in order.
  - **Who can read what** (fixture rows inserted as `postgres`):
    - a customer sees the payments and refunds of their own booking only;
    - front desk (`payments.view`) sees all;
    - an editor sees none, and anon sees none;
    - `payment_events` is visible to `payments.view` only, not to the customer.
  - **No direct writes:** `insert`, `update` and `delete` by `authenticated` throw `42501` on all three tables.
  - **Constraints:**
    - a second `created` payment for the same booking violates `payments_one_open_order`;
    - an amount of 0 is rejected;
    - currency `USD` is rejected.
- [ ] **Step 2: Run** `npm run test:db`. Expected: FAIL (`payments` missing).
- [ ] **Step 3: Write the migration** as the Interfaces block says, with a `set_updated_at` trigger on `payments`.
- [ ] **Step 4: Run** `npx supabase db reset && npm run test:db`. Expected: PASS (all files). Regenerate types; `npm run typecheck` passes.
- [ ] **Step 5: Commit** `git commit -m "add payment and refund tables"`

### Task 2: Payment functions: confirm exactly once, late payments, refunds

**Files:**
- Create: `supabase/migrations/20261216000002_payment_functions.sql`, `supabase/tests/database/payment_flow.test.sql`

**Interfaces:**
- Consumes: Task 1 tables; Phase 4's `private.open_hold(uuid)`, `public.confirm_booking`, `public.complete_booking` and `private.expire_holds()`.
- Produces. All functions are `security definer set search_path = ''`, with execute granted to **`service_role` only** unless stated:
  - `public.record_payment_order(p_booking_id uuid, p_provider text, p_order_id text, p_amount_minor bigint) returns void`
    - **Checks** (booking row `for update`):
      - the booking is `pending_payment` with an open hold, else `KR002` "This booking can't be paid now.";
      - `p_amount_minor = total_minor`, else `KR004`.
    - **Effect:** inserts the `created` payment, then extends the hold: `expires_at = greatest(expires_at, now() + interval '15 minutes')`.
    - **A second order** for a booking that already has a `created` one raises `KR002` "A payment is already open for this booking."
  - `public.open_payment_order(p_booking_id uuid) returns table (provider_order_id text, amount_minor bigint)`
    - Returns the booking's `created` payment, if any, so the service can reuse it.
  - `public.record_payment_captured(p_order_id text, p_payment_id text, p_amount_minor bigint, p_currency text, p_method text) returns text`
    - **Locks:** the payment row (`for update`), then its booking. If the order is unknown, it raises `KR004`.
    - **Returns exactly one of:**

      | Result | When | Effect |
      |---|---|---|
      | `'already_confirmed'` | The payment is already `paid` with this payment id | Nothing changes |
      | `'mismatch'` | The amount or currency differs from the payment row | Payment `paid`, `review_reason = 'amount_mismatch'`; the booking is untouched |
      | `'confirmed'` | The booking is `pending_payment` (or `hold`) with an open hold | Payment `paid`, `verified_at`, `method`; booking `confirmed`, `confirmed_at`; hold released (`converted`) |
      | `'late'` | Any other booking status, **including `pending_payment` whose hold has already run out** but which the expiry job hasn't tidied yet | Payment `paid`, `review_reason = 'late_payment'`; the booking is left for the expiry job |

    - The **first** of these on a fresh payment wins. A **different** payment id arriving for an order that is already `paid` raises `KR004`, and the payment is flagged `amount_mismatch`, so staff refund the extra.
  - `public.record_payment_failed(p_order_id text, p_payment_id text, p_reason text) returns void`
    - Sets `failure_reason` (≤ 300). The status stays `created`, so the guest can retry. It does nothing if the payment is already `paid`.
  - `public.request_refund(p_payment_id uuid, p_amount_minor bigint, p_reason text) returns uuid`
    - **Session:** called with the **staff member's own session** (grant `authenticated`), like Phase 4's staff functions.
    - **Permission:** `public.has_permission('refunds.create')`, else `42501`. `created_by = auth.uid()`.
    - **Locks** the payment `for update`, which must be `paid`.
    - **Amount:** `p_amount_minor` plus the sum of refunds that aren't `failed` must be ≤ `amount_minor`, else `KR005`. The reason must be 3–300 characters.
    - **Effect:** inserts a `pending` refund and returns its id.
  - `public.record_refund_result(p_refund_id uuid, p_provider_refund_id text, p_status refund_status, p_failure text) returns void`
    - Sets these fields, plus `processed_at` when the status is `processed`. It is idempotent: the same values twice are a no-op.
    - A refund that is already `processed` never goes back to `pending`.
  - `public.mark_payment_reviewed(p_payment_id uuid) returns void`: sets `reviewed_at`. It needs `refunds.create` (grant `authenticated`, checked inside).
  - **Changed Phase 4 functions** (`create or replace`, same signatures, grants kept):
    - `complete_booking`: hold `expires_at = now() + interval '30 minutes'` (`PAYMENT_MINUTES`, replacing 24 hours).
    - `confirm_booking`: needs a `p_note` of at least 3 characters, else `22023` "Say how this booking was paid."
- Constants go at the top of the migration: `PAYMENT_MINUTES 30`, `CHECKOUT_MINUTES 15`.

- [ ] **Step 1: Write `payment_flow.test.sql` (failing).** Use a fixture room type with 1 room, and a customer booking in `pending_payment`. Assertions:
  - **Order:**
    - `record_payment_order` stores the order and pushes `expires_at` to ≥ now() + 14 min;
    - a second order → `KR002`;
    - the wrong amount → `KR004`;
    - an order for a `hold` (details not entered) booking → `KR002`.
  - **RF#1:** `record_payment_captured` called twice with the same ids returns `'confirmed'`, then `'already_confirmed'`. The booking is `confirmed` once (one `confirmed_at`), and the hold is released.
  - **RF#2, not yet tidied:** with the hold's `expires_at` in the past and **before** `expire_holds()` runs, a capture returns `'late'` and the booking is not confirmed.
  - **RF#2:** set the hold's `expires_at` to the past and run `expire_holds()`. Then `record_payment_captured` returns `'late'`: the booking stays `expired`, the payment is `paid` with `review_reason = 'late_payment'`, and `search_availability` still shows the room free.
  - **RF#3:**
    - the amount is 1 paisa less → `'mismatch'`, the booking still `pending_payment`, the payment flagged;
    - currency `USD` → `'mismatch'`;
    - an unknown order → `KR004`;
    - a second, different payment id on a paid order → `KR004`, and the payment flagged.
  - **RF#5:** `record_payment_failed` keeps the payment `created`, with `failure_reason` set; `open_payment_order` returns the same order id; a capture afterwards still confirms.
  - **RF#4, refunds:**
    - on a ₹13,650 payment, refunding ₹10,000 succeeds; then ₹4,000 → `KR005`; then ₹3,650 succeeds;
    - after `record_refund_result(..., 'failed', ...)` on the first refund, ₹10,000 can be refunded again;
    - front desk (no `refunds.create`), using its own session → `42501`;
    - a reason of "" → `22023`.
  - **Changed Phase 4 functions:**
    - `confirm_booking` with note "" → `22023`, and with "Paid by bank transfer" → ok;
    - `complete_booking` sets the hold ≈ now() + 30 min.
  - **Access:**
    - `anon` can't execute any of the new functions;
    - `authenticated` can execute only `request_refund` and `mark_payment_reviewed`, which check the permission inside;
    - `service_role` can execute all of them.
- [ ] **Step 2: Run** `npm run test:db`. Expected: FAIL.
- [ ] **Step 3: Write the migration.**
- [ ] **Step 4: Run** `npx supabase db reset && npm run test:db`. Expected: PASS. Regenerate types.
- [ ] **Step 5: Commit** `git commit -m "add payment functions: confirm once, late payments, refunds"`

### Task 3: The payment provider (Razorpay and fake) and its settings

**Files:**
- Create: `src/services/payments/provider.ts`, `razorpay.provider.ts`, `fake.provider.ts`, `tests/unit/payment-provider.test.ts`, `tests/unit/payment-env.test.ts`
- Modify: `src/lib/env.server.ts`, `.env.example`

**Interfaces:**
- Produces:
  - `serverEnv()` gains:
    - `PAYMENT_PROVIDER: 'razorpay' | 'fake'` (default `'razorpay'`);
    - `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` and `RAZORPAY_WEBHOOK_SECRET`: required when the provider is `razorpay`; in `fake` mode they default to `rzp_test_fake`, `fake_key_secret` and `fake_webhook_secret`;
    - `parseServerEnv` throws "The fake payment provider can't be used in production." when `NODE_ENV === 'production'` and the provider is `fake`.
  - `type ProviderPayment = { id: string; orderId: string; status: 'created' | 'authorized' | 'captured' | 'refunded' | 'failed'; amountMinor: number; currency: string; method: string | null }`.
  - `interface PaymentProvider`:
    - `name: 'razorpay' | 'fake'`; `keyId: string`;
    - `createOrder(i: { amountMinor: number; receipt: string; notes: Record<string, string> }): Promise<{ orderId: string }>`;
    - `fetchPayment(paymentId: string): Promise<ProviderPayment>`;
    - `paymentsForOrder(orderId: string): Promise<ProviderPayment[]>`;
    - `capture(paymentId: string, amountMinor: number): Promise<ProviderPayment>`;
    - `refund(paymentId: string, amountMinor: number, notes: Record<string, string>): Promise<{ refundId: string; status: 'pending' | 'processed' | 'failed' }>`;
    - `checkoutSignatureOk(orderId: string, paymentId: string, signature: string): boolean`;
    - `webhookSignatureOk(rawBody: string, signature: string): boolean`.
  - `paymentProvider(): PaymentProvider` picks the implementation from `serverEnv()`.
- **Razorpay implementation** (`razorpay.provider.ts`):
  - **API calls:**
    - `POST https://api.razorpay.com/v1/orders` `{amount, currency: 'INR', receipt, notes}`;
    - `GET /v1/payments/:id`;
    - `GET /v1/orders/:id/payments`;
    - `POST /v1/payments/:id/capture` `{amount, currency}`;
    - `POST /v1/payments/:id/refund` `{amount, notes}`.
  - **Auth:** HTTP Basic `keyId:keySecret`, with a 10 s timeout.
  - **Errors** throw `PaymentProviderError` with the status code and Razorpay's `error.code` only, never the request body or the key.
  - **Signatures:**
    - checkout: `hex(HMAC_SHA256(keySecret, orderId + "|" + paymentId))`;
    - webhook: `hex(HMAC_SHA256(webhookSecret, rawBody))`;
    - both compared with `crypto.timingSafeEqual` on equal-length buffers; a different length means false.
- **Fake implementation** (`fake.provider.ts`):
  - **IDs:** `order_fake_<16 hex>`; payment ids `pay_fake_<orderId suffix>_<ok|fail>`.
  - **Payments:** `fetchPayment` reads the amount from `payments.amount_minor` (service client) and reports `captured` for `_ok` and `failed` for `_fail`. `refund` returns `{refundId: 'rfnd_fake_<hex>', status: 'processed'}`.
  - **Signatures:** the same HMAC rules as Razorpay, with the fake secrets, so the verify and webhook code paths are the real ones.

- [ ] **Step 1: Write the unit tests (failing).**
  - **`payment-provider.test.ts`, signatures:** checkout and webhook signatures match vectors computed in the test with `node:crypto` from fixed inputs; a changed byte, a wrong length, or an empty string → false.
  - **`payment-provider.test.ts`, the Razorpay calls** (with `fetch` mocked):
    - `createOrder` sends the amount as an integer, `currency: 'INR'` and a Basic auth header;
    - a 400 from Razorpay throws `PaymentProviderError` whose message contains neither the key secret nor the request body;
    - `fetchPayment` maps `amount`, `currency`, `order_id`, `status` and `method`.
  - **`payment-env.test.ts`:**
    - `fake` in production throws the exact message;
    - `razorpay` without a key secret throws;
    - `fake` in development fills the fake defaults.
- [ ] **Step 2: Run** `npm test`. Expected: FAIL.
- [ ] **Step 3: Implement** the three files and the env change. Add the four variables to `.env.example`, with empty values and the comment "Razorpay Dashboard → Test Mode → API Keys / Webhooks. Server only."
- [ ] **Step 4: Run** `npm test && npm run typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "add the Razorpay payment provider and a fake one for tests"`

### Task 4: Payment service and the payment API

**Files:**
- Create:
  - `src/services/payments/payments.service.ts`;
  - `src/app/api/payments/order/route.ts`, `src/app/api/payments/verify/route.ts`, `src/app/api/payments/webhook/route.ts`;
  - `tests/e2e/payment-api.spec.ts`, `tests/e2e/helpers/payments.ts`.
- Modify: `src/lib/bookings/errors.ts` (KR004, KR005), `src/services/notifications/templates.ts`, `notification.service.ts`, `playwright.config.ts` (`webServer.env.PAYMENT_PROVIDER = 'fake'`).

**Interfaces:**
- Consumes: Task 2 functions (through the service-role client); Task 3 `paymentProvider()`; Phase 4's `bookingRoute`, `readBody`, `getBooking`, `sendBookingEmail` and `jsonError`.
- Produces:
  - `startPayment(db: Db, userId: string, bookingId: string): Promise<{ orderId: string; amountMinor: number; keyId: string; provider: 'razorpay' | 'fake'; prefill: { name: string; email: string; contact: string }; reference: string }>`
    - Loads the booking as its owner (`getBooking(db, id, {ownerId})`; another user's booking gives 404).
    - Reuses `open_payment_order`. Otherwise it calls `createOrder({amountMinor: total, receipt: reference, notes: {booking_id, reference}})`, then `record_payment_order`.
    - If recording fails after Razorpay created the order, the order is left unused (harmless) and the error is mapped as usual.
  - `verifyCheckout(db: Db, userId: string, input: { bookingId: string; orderId: string; paymentId: string; signature: string }): Promise<{ status: 'confirmed' | 'already_confirmed' | 'late' | 'mismatch' }>`, in this order:
    1. The booking must be the user's (else 404).
    2. The order must belong to that booking (else 404).
    3. `checkoutSignatureOk` (else 400 "We couldn't verify this payment.").
    4. `fetchPayment`; if `authorized`, `capture(amount)`; if not `captured` after that, return 409 "The payment hasn't gone through yet."
    5. `record_payment_captured` with the **provider's** amount, currency and method.
    6. Only on `'confirmed'`: `sendBookingEmail('confirmed', ...)`.
  - `handleWebhook(rawBody: string, signature: string | null, eventId: string | null): Promise<{ status: number; outcome: string }>`
    - **Rejects:** a bad or missing signature → 400 `invalid_signature`; a missing event id → 400.
    - **Dedupe:** inserts into `payment_events` with `on conflict do nothing`. A duplicate → 200 `duplicate`.
    - **Events:**

      | Event | Handling |
      |---|---|
      | `payment.captured`, `order.paid` | `record_payment_captured` from `payload.payment.entity` (the confirmation email on `'confirmed'` only) |
      | `payment.failed` | `record_payment_failed` |
      | `refund.processed`, `refund.failed` | `record_refund_result`, found by `provider_refund_id`, with the refunded email on `processed` |
      | Anything else | 200 `ignored` |

    - **Outcome:** stored on the `payment_events` row. Unknown order ids → 200 `unknown_order`, so Razorpay doesn't retry forever.
  - **Routes:**

    | Route | Rate limit | Answers | Notes |
    |---|---|---|---|
    | `POST /api/payments/order` | `bookingRoute(..., {limitKey: 'payment', limit: 20})` | 200 with `startPayment`'s result | Body `{bookingId}` (Zod uuid) |
    | `POST /api/payments/verify` | `limit: 30` | 200 `{status}` | Body `{bookingId, orderId, paymentId, signature}` (strings ≤ 100) |
    | `POST /api/payments/webhook` | — | `{outcome}` with the status from `handleWebhook` | No session. Reads `await request.text()`, `x-razorpay-signature` and `x-razorpay-event-id`. `Cache-Control: no-store` |

  - **Email changes:**
    - `BookingEmailKind` gains `"refunded"`;
    - the `confirmed` email gains the line "Paid ₹13,650.00 online (Razorpay payment pay_…)" when a payment exists;
    - the `refunded` email says "We've refunded ₹X for booking KR-…. It can take 5–7 working days to reach your account."

- [ ] **Step 1: Write `payment-api.spec.ts` (failing),** using helpers that create a `pending_payment` booking and sign fake payloads with the fake secrets.
  - **Paying:**
    - `/order` returns an order, and calling it again returns the **same** order id;
    - `/verify` with a good fake signature → `confirmed`, the booking shows "Confirmed", and Mailpit has exactly one confirmation email;
    - `/verify` with a forged signature → 400, and the booking is unchanged.
  - **Another guest:** their `bookingId` on `/order` or `/verify` → 404.
  - **RF#1:** `/verify` and a signed `payment.captured` webhook **in parallel** for the same payment: one confirms, the other is already confirmed. Mailpit holds **one** email.
  - **The webhook alone:**
    - the same event id posted twice → the second is `duplicate`;
    - a bad signature → 400;
    - an unknown event type → 200 `ignored`;
    - a `payment.failed` webhook → the booking still `pending_payment`.
  - **Signed out:** `/order` and `/verify` → 401.
- [ ] **Step 2: Run** `npm run test:e2e -- payment-api`. Expected: FAIL.
- [ ] **Step 3: Implement** the service, the routes and the template changes.
- [ ] **Step 4: Run** `npm run test:e2e -- payment-api && npm test && npm run typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "add the payment API: order, verify and webhook"`

### Task 5: The guest pays

**Files:**
- Create: `src/components/website/booking/pay-button.tsx`, `src/app/my-bookings/[reference]/pay-actions.ts`, `tests/e2e/payment-guest.spec.ts`
- Modify: `src/app/my-bookings/[reference]/page.tsx`, `src/app/(website)/book/[reference]/page.tsx` (after details, go to the pay screen), `src/lib/bookings/status.ts` (if a label changes)

**Interfaces:**
- Consumes: Task 4's `startPayment` and `verifyCheckout`, as server actions `startPaymentAction(bookingId)` and `verifyPaymentAction(input)`. They use the same service, not the HTTP routes.
- Produces:
  - **The pay screen** is `/my-bookings/<ref>` while the booking is `pending_payment`:
    - the total, "Pay ₹13,650.00 now", and the countdown "Waiting for payment until 14:32 (12:04 left)" (Phase 4's `HoldCountdown`);
    - the button text replaces "online payment is coming soon".
  - **`PayButton`:**
    - **Razorpay:** loads `checkout.js` once, then opens it with `{key, order_id, amount, currency: 'INR', name: 'Kovalam Resort', description: reference, prefill}`. The `handler` calls `verifyPaymentAction`.
    - **Fake:** shows a dialog, "Test payment (no money moves)", with **Pay** and **Fail** buttons. These build fake ids and signatures **on the server** (a dev-only action that refuses when the provider isn't `fake`) and call the same verify path.
  - **Results:**

    | Result | What the guest sees |
    |---|---|
    | `confirmed` or `already_confirmed` | The page refreshes to "Confirmed. Paid ₹13,650.00." |
    | `late` | "Your payment arrived after this booking expired. We'll refund it within 2 working days." |
    | `mismatch` | "Something went wrong with this payment. The resort will contact you." |
    | Closing Razorpay (`modal.ondismiss`) | "Payment not completed. You can try again." |
    | Failure (`payment.failed` handler) | "The payment failed: <Razorpay's description, ≤ 120 chars>. You can try again." |

- [ ] **Step 1: Write `payment-guest.spec.ts` (failing):**
  - **Paying:** book a test room → enter details → the pay screen with the total and the countdown → Pay (fake) → "Confirmed. Paid ₹…" → `/my-bookings` lists it as Confirmed.
  - **RF#5:** Fail first → "The payment failed…" → Pay → confirmed. The database has one payment row for the booking.
  - **After expiry:** with the hold set to the past (helper), the pay button is gone and the page says "This booking has expired".
  - **Another guest's booking:** opening its pay screen → 404.
- [ ] **Step 2: Run** `npm run test:e2e -- payment-guest`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the same. Expected: PASS. Also run `npm run test:e2e -- booking` (the Phase 4 specs still pass with the 30-minute window).
- [ ] **Step 5: Commit** `git commit -m "let guests pay online with Razorpay"`

### Task 6: Staff: payments, refunds and payments that need attention

**Files:**
- Create: `src/app/admin/(panel)/payments/page.tsx`, `src/app/admin/(panel)/payments/actions.ts`, `src/components/admin/payments/{payments-table,refund-form,payment-panel}.tsx`, `tests/e2e/payment-admin.spec.ts`
- Modify: `src/app/admin/(panel)/bookings/[reference]/page.tsx` (+ the Payments panel; the confirm dialog's note becomes required), the admin nav (a "Payments" item for `payments.view`), `src/services/bookings/staff-bookings.service.ts` (payments in `StaffBookingView`)

**Interfaces:**
- Consumes: Tasks 2–4.
- Produces:
  - `listPayments(f: { needsAttention?: boolean; status?: payment_status; page?: number }): Promise<{ payments: PaymentRow[]; total: number }>`, 25 per page, newest first. Each row has the reference, guest name, amount, refunded total, status, method, review reason and the Razorpay ids.
  - **Server actions:**

    | Action | Permission | Effect | Audit |
    |---|---|---|---|
    | `refundPaymentAction(paymentId, amountRupees, reason)` | `refunds.create` | Converts rupees to paise with integer maths (≤ 2 decimals, Zod), then `request_refund` **with the staff member's session client** → `provider.refund` → `record_refund_result` (service client). A provider error marks the refund `failed`, with Razorpay's error code | `payment.refund_requested` |
    | `checkPaymentAction(paymentId)` | `payments.view` | Asks the provider `paymentsForOrder` and records any captured payment through `record_payment_captured`, so a missed webhook is fixed by hand | `payment.checked` |
    | `markReviewedAction(paymentId)` | `refunds.create` | `mark_payment_reviewed` | — |

  - **Booking page Payments panel** (`payments.view`): each payment with status, method, amount, refunded and when, its refunds, the refund form (`refunds.create`), and a "Check with Razorpay" button for `created` payments.
  - **Confirm by hand:** the dialog asks "How was it paid?" (required).
  - **The `/admin/payments` page:**
    - the tabs **All** and **Needs attention (n)**;
    - Needs attention lists `review_reason` set and not reviewed, with the reason in words: "Paid after the booking expired: refund it" or "Paid a different amount: check and refund";
    - each row has **Refund** and **Mark as handled** buttons.

- [ ] **Step 1: Write `payment-admin.spec.ts` (failing):**
  - **Who sees what:**
    - front desk sees the Payments panel and the list, but no refund form;
    - an editor gets 403 on `/admin/payments`;
    - a manager refunds ₹5,000 of a ₹13,650 payment → the refund row is "Processed", and the guest gets the refunded email.
  - **RF#4:** two refund submissions of ₹10,000 at once → one succeeds, the other shows "That's more than is left to refund."
  - **RF#2:** a late payment (created through the helper: expire, then a signed webhook) appears under Needs attention with "Paid after the booking expired". After a refund and Mark as handled, it leaves the list.
  - **Confirm by hand:**
    - confirming without a note → "Say how this booking was paid.";
    - with "Bank transfer" → confirmed, with an audit row `booking.confirmed`.
  - **Check with Razorpay:** with the fake provider and a `created` payment whose fake order has an `_ok` payment, it confirms the booking.
- [ ] **Step 2: Run** `npm run test:e2e -- payment-admin`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the same. Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "add payments, refunds and payments needing attention to the admin panel"`

### Task 7: Docs, the full gate and a Razorpay test-mode check

**Files:**
- Modify: `docs/architecture/roles-and-permissions.md` (§5 payment rows as built, §7 routes, a new "Phase 5 payment functions" list), `docs/superpowers/plans/2026-12-12-kovalamresort-roadmap.md` (Phase 5 "As built"), `README.md` (Razorpay setup)

- [ ] **Step 1: Docs.** Write the README section "Payments (Razorpay)":
  1. Create a Razorpay account and switch to **Test Mode**.
  2. Go to API Keys → Generate, then put `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` in `.env.local`.
  3. Set the webhook URL to `<site>/api/payments/webhook`, with the events `payment.captured`, `payment.failed`, `order.paid`, `refund.processed` and `refund.failed`. Choose a secret and put it in `RAZORPAY_WEBHOOK_SECRET`.
  4. Locally, the webhook needs a tunnel (for example `cloudflared tunnel --url http://localhost:3000`). Without one, verify still confirms payments, and "Check with Razorpay" catches the rest.
  5. Use `PAYMENT_PROVIDER=fake` for offline development.
  6. Use Razorpay's test cards and UPI ids from its docs.
- [ ] **Step 2: The full gate from clean:**
  - Run: `npx supabase db reset && npm run lint && npm run typecheck && npm test && npm run test:db && npm run test:e2e && npm run build`.
  - Expected: all pass, with no `[WebServer] Error` lines except the known class.
- [ ] **Step 3: Live test-mode check.** Do this **only if the user has put Razorpay test keys in `.env.local`**; otherwise, note it in the ledger as not done.
  - With `PAYMENT_PROVIDER=razorpay`, book → Pay → Razorpay test card → confirmed.
  - Then refund ₹100 from admin → the refund appears in the Razorpay dashboard.
  - Record the result (no ids or keys) in the ledger.
- [ ] **Step 4: Commit** `git commit -m "document Phase 5"`
