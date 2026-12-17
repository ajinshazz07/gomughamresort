# Kovalam Resort

Resort website and booking system: public site, customer accounts, and a staff admin panel.
Next.js (App Router) + React + TypeScript, Supabase (Auth, Postgres, Storage), Tailwind + shadcn/ui.

- Design spec: `KovalamResort_Full_System_Design.pdf` (kept outside the repo)
- Roles and permissions (part of the spec): `docs/architecture/roles-and-permissions.md`
- Roadmap and build process: `docs/superpowers/plans/2026-12-12-kovalamresort-roadmap.md`

## What works now (Phases 1–6)

- Customers: register, log in, log out, reset password, `/my-bookings`.
- Staff: log in at `/admin/login`, admin panel with a sidebar filtered by permission.
- Roles `customer`, `front_desk`, `editor`, `manager`, `admin`, enforced by Postgres RLS and server-side checks.
- No public admin signup: staff accounts come from `npm run create-admin`.
- Public website built from the CMS: `/` is the page with the address `home`, other pages are at `/<address>`. Header menu, footer with contact details, SEO tags, `/sitemap.xml`, `/robots.txt`.
- Admin → **CMS** (`/admin/cms`): pages made of blocks (hero, text, image, gallery, FAQ, call to action, facilities list), Preview, Publish and Unpublish; **Media** (upload, alt text, replace, delete only when unused); **Facilities**. Admin → **Settings**: contact details, check-in/out times, social links.
- Drafts never show on the site: Publish saves a checked, frozen copy of the page and the site shows only that.
- Rooms and prices (Phase 3): Admin → **Rooms** (room types with photos and amenities, physical rooms, housekeeping status), **Rates** (rate plans, a month calendar of nightly prices, bulk changes such as weekend prices, minimum stay, closed to arrival, stop sell), **Inventory** (a month calendar of calculated availability: total rooms − out of order + adjustment − booked; nobody types an "available" number), **Guests** (search customers, edit name and phone).
- Public `/rooms` and `/rooms/<address>` pages, a **Room cards** block for CMS pages, and `GET /api/availability?checkIn=YYYY-MM-DD&checkOut=YYYY-MM-DD&adults=2&children=0&rooms=1`, which returns each bookable room type and plan with the price for the whole stay, GST included (60 searches a minute per address).
- Every rate, inventory, room type, rate plan and guest change is written to the audit log.
- Booking (Phase 4): guests search at `/book` (or **Check availability** on a room page), click **Book**, log in if needed, and the room is **held for 15 minutes** while they enter their details. **Confirm booking** makes it "Waiting for payment" for 30 minutes and opens payment (Phase 5, below); `/my-bookings` lists their bookings, and they can cancel until the resort confirms. Two people can never get the last room: the database locks each night and checks again.
- Admin → **Bookings** (`/admin/bookings`): filter by status, arrival dates or reference/name/email/phone; open a booking to **Confirm (paid at property)** (staff must say how it was paid), **Assign rooms**, **Check in**, **Check out** (the room becomes Dirty) or **Cancel booking** (managers and admins, with a reason). **New booking** takes walk-in and phone bookings, confirmed at once. The inventory calendar shows **Booked** per night. Every booking change is in the audit log (reference and status only, no guest details).
- Payments (Phase 5): the guest pays the full amount with Razorpay Checkout. The server checks Razorpay's signature, fetches the payment from Razorpay and confirms the booking exactly once (from the checkout callback or the webhook, whichever comes first). A payment after the booking expired, or of a different amount, never confirms it: it goes to **Needs attention** for a refund.
- Admin → **Payments** (`/admin/payments`, `payments.view`): every payment, newest first, and a **Needs attention (n)** list. A booking's page has a **Payments** panel with its payments and refunds, **Check with Razorpay** (finds a payment whose webhook never came), **Check refunds with Razorpay** (while a refund is pending: records how it ended if the refund webhook never came) and, for managers and admins (`refunds.create`), **Refund** (part or all; two refunds at once can never exceed what was paid) and **Mark as handled**.
- Emails: "received", "confirmed", "cancelled" and "refunded" emails go to the guest after the change is saved. A failed email never undoes a booking.

- OTA channel manager (Phase 6): reservations, changes and cancellations from Booking.com, Agoda, Expedia and MakeMyTrip arrive through one channel manager and become bookings exactly once. Availability and rates are pushed back out through a retrying queue. Today only the built-in **fake** channel manager exists (development and tests; refused in production). The real provider is added once the owner chooses one (see "OTA channel manager" below).
- Admin → **OTA** (`/admin/ota`, `ota.view`): **Connections**, **Mappings**, **Events** and **Sync log**, and a **Needs attention (n)** list (failed events, failed syncs, overbooked stays). Managers and admins (`ota.sync`) can **Sync now** and **Retry**; only admins (`ota.manage`) add connections and mappings. OTA bookings show their source, "OTA reservation … · Paid to … / Pay at property" and an **Overbooked** badge. They have no Razorpay actions and cannot be cancelled by staff: cancel them on the OTA. The dashboard counts overbooked upcoming stays.

### Payments (Razorpay)

1. Create a Razorpay account and switch to **Test Mode**.
2. Go to **API Keys → Generate**, then put `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` in `.env.local` (server only, never `NEXT_PUBLIC_`), and set `PAYMENT_PROVIDER=razorpay`.
3. In **Webhooks**, set the URL to `<site>/api/payments/webhook` with the events `payment.captured`, `payment.failed`, `order.paid`, `refund.processed` and `refund.failed`. Choose a secret and put it in `RAZORPAY_WEBHOOK_SECRET`.
4. Locally, the webhook needs a tunnel (for example `cloudflared tunnel --url http://localhost:3000`). Without one, the checkout callback still confirms payments, **Check with Razorpay** on the booking page catches the rest, and **Check refunds with Razorpay** records refunds (they stay Pending until then).
5. Use `PAYMENT_PROVIDER=fake` for offline development and the tests: a built-in Pay dialog, no Razorpay account needed. `fake` is refused in production.
6. Pay with Razorpay's test cards and UPI ids from its documentation.

Placeholder rules until the owner decides: full payment only, INR only, 30 minutes to pay (opening the payment keeps the rooms at least 15 more minutes, once), refunds decided by staff, pay at the hotel only for bookings staff make or confirm.

### OTA channel manager

An OTA reservation is **always recorded**. If no room is left it is saved as confirmed and flagged **Overbooked** for staff to resolve. The OTA's amounts are stored as sent, and no Razorpay order is created for it.

1. **Connect.** Admin → OTA → Connections → **Add connection**: a name, the provider (`fake` for now), the property ID the channel manager gave you, and a **secret name**. Then add **Mappings** from each rate plan to the channel manager's room and rate IDs.
2. **Secrets are environment variable names.** The secret name must look like `OTA_STAAH_SECRET`. Put the value in that server environment variable (never in the database, never `NEXT_PUBLIC_`). The value is read on the server only and never shown.
3. **Worker secret.** Set `OTA_WORKER_SECRET` (32+ characters; required in production). `pg_cron` calls `POST /api/ota/worker` every minute with the header `x-ota-worker-secret`, which sends queued availability and rate changes (failures back off 1, 2, 4 … 60 minutes and stop at `failed` after 8 retries, until staff press **Retry**).
4. **Tell the database where the worker is.** In Supabase, add two Vault secrets: `ota_worker_url` (for example `https://<site>/api/ota/worker`) and `ota_worker_secret` (the same value as `OTA_WORKER_SECRET`). Until both exist the cron job does nothing.
5. **Webhook.** Point the channel manager at `<site>/api/ota/webhook/<provider>`. Requests are accepted only with a valid signature.
6. **Locally**, set `OTA_FAKE_SECRET` and `OTA_WORKER_SECRET` in `.env.docker.local` for the e2e tests (see `.env.example`).

Availability and rates are pushed for today to today + 365 days. Staff changes to an OTA booking are not possible here: change or cancel it on the OTA and the channel manager tells us.

### Booking emails

Email is sent through SMTP when `SMTP_HOST` is set (`SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`; server only, never `NEXT_PUBLIC_`). Locally, point it at Supabase's Mailpit (`SMTP_HOST=127.0.0.1`, `SMTP_PORT=54325`) and read every email at http://127.0.0.1:54324. Without `SMTP_HOST`, emails are skipped and a line is logged.

### Booking API (for another front end or a mobile app)

Sign the customer in with Supabase Auth, then send their access token. Prices come from the database; any price in the request is ignored.

```bash
curl -X POST http://localhost:3000/api/bookings/hold \
  -H "Authorization: Bearer $ACCESS_TOKEN" -H "Content-Type: application/json" \
  -d '{"ratePlanId":"<from /api/availability>","checkIn":"2027-01-10","checkOut":"2027-01-12","adults":2,"children":0,"rooms":1}'
# 201 {"booking":{"id":…,"reference":"KR-…","status":"hold","holdExpiresAt":…,"totalMinor":…}}

curl -X POST http://localhost:3000/api/bookings -H "Authorization: Bearer $ACCESS_TOKEN" -H "Content-Type: application/json" \
  -d '{"bookingId":"<id>","guestName":"Ann Mary","guestEmail":"ann@example.com","guestPhone":"+91 98470 11111","specialRequests":""}'

curl http://localhost:3000/api/bookings/KR-ABC234 -H "Authorization: Bearer $ACCESS_TOKEN"   # id or reference; others' bookings → 404
```

Errors are `{"error": "<message for the guest>"}` with 400 (bad input), 401 (not signed in), 404 (not yours), 409 (sold out, or wrong status), 429 (too many open bookings or requests). Holds: 10 a minute per user. The website's cookie session works on the same routes.

### Placeholder rooms and prices (until the owner confirms)

`npx supabase db reset` loads sample data: Deluxe Sea View (6 rooms, rooms 101–106), Garden Cottage (4 rooms, 201–204) and Family Suite (2 rooms, 301–302), each with "Room only" and "Bed and breakfast" plans and a year of prices (Friday and Saturday ₹1,000 higher). Change them in Admin → **Rooms** and **Rates**: no code change needed.

GST is a placeholder rule in the database (`private.gst_minor` in `supabase/migrations/20261214000002_availability.sql`): 5% when the nightly price is ₹7,500 or less, 18% above. Confirm it with the resort's accountant before taking bookings.

### Publishing a page (local)

1. `npx supabase db reset` loads demo pages: Home and About (published) and Contact (draft).
2. Sign in at `/admin/login` as an editor, manager or admin, open **CMS**, pick a page.
3. Edit blocks and **Save section**, use **Preview**, then **Publish**. The change is live at once.

## Code layout

- `src/app`: routes only (website, `(customer-auth)`, `admin`, `api`). Server actions sit next to their page in `actions.ts`.
- `src/features/<name>/{components,services,schemas,lib}`: one folder per business feature: `auth`, `rooms`, `bookings`, `availability`, `inventory`, `rates`, `payments`, `ota`, `customers`, `cms`, `admin`, `website`. `components/admin` and `components/website` keep staff and public screens apart.
- `src/shared`: code every feature uses: `ui` (buttons, inputs), `hooks`, `lib` (money, dates, permissions, env).
- `src/server`: server-only code used by many features: `supabase` (privileged and request clients), `audit`, `notifications`, `security`. The browser client is `src/lib/supabase/client.ts`.
- `src/types/database.ts` is generated (`npm run gen:types`); don't edit it.
- Database: `supabase/migrations` and `supabase/tests/database` (pgTAP). Other tests: `tests/unit` and `tests/e2e`.

## Prerequisites

- Node.js 24+
- Docker Desktop, running (the local Supabase stack runs in Docker)

## Local setup

```bash
npm install
npx supabase start            # prints the local API URL and keys
cp .env.example .env.local    # then fill in the values printed above
npx supabase db reset         # applies migrations + supabase/seed.sql
npm run create-admin -- --email you@example.com --password 'a-strong-password' --name "Your Name"
npm run dev                   # http://localhost:3000
```

Local tools: Supabase Studio http://127.0.0.1:54323, local email inbox (Mailpit) http://127.0.0.1:54324.

`create-admin` accepts `--role admin|manager|editor|front_desk` (default `admin`). It refuses to run against a
non-local project unless `--allow-remote` is passed.

## Tests

| Command | What it checks |
|---|---|
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript |
| `npm test` | Unit tests (Vitest) |
| `npm run test:db` | Database tests (pgTAP): roles, permissions, RLS, triggers |
| `npm run test:e2e` | Browser tests (Playwright) against the local stack |
| `npm run build` | Production build |

Run everything from a clean database:

```bash
npx supabase db reset && npm run lint && npm run typecheck && npm test && npm run test:db && npm run test:e2e && npm run build
```

After changing the schema, regenerate types with `npm run gen:types`.

## Database changes

Only through files in `supabase/migrations/`, committed to git. New tables must first be added to the
access matrix in `docs/architecture/roles-and-permissions.md` (§5) and get pgTAP tests (§9).

## Hosted setup (staging / production)

1. Create a Supabase project (free plan is fine for staging; production needs Pro for backups).
2. `npx supabase link --project-ref <ref>` then `npx supabase db push`.
3. In Supabase Auth settings: Site URL = your site, add `<site>/auth/callback` to redirect URLs,
   keep **email confirmations on**, and set up your own SMTP for real email volume.
4. Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_SITE_URL` and
   `SUPABASE_SERVICE_ROLE_KEY` in the hosting provider. Never prefix secrets with `NEXT_PUBLIC_`.
5. Create the first admin: `npm run create-admin -- ... --allow-remote` with the hosted values in the environment.

Never commit `.env.local`.
