# Kovalam Resort

Resort website and booking system: public site, customer accounts, and a staff admin panel.
Next.js (App Router) + React + TypeScript, Supabase (Auth, Postgres, Storage), Tailwind + shadcn/ui.

- Design spec: `KovalamResort_Full_System_Design.pdf` (kept outside the repo)
- Roles and permissions (part of the spec): `docs/architecture/roles-and-permissions.md`
- Roadmap and build process: `docs/superpowers/plans/2026-12-12-kovalamresort-roadmap.md`

## What works now (Phases 1–3)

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

### Placeholder rooms and prices (until the owner confirms)

`npx supabase db reset` loads sample data: Deluxe Sea View (6 rooms, rooms 101–106), Garden Cottage (4 rooms, 201–204) and Family Suite (2 rooms, 301–302), each with "Room only" and "Bed and breakfast" plans and a year of prices (Friday and Saturday ₹1,000 higher). Change them in Admin → **Rooms** and **Rates**: no code change needed.

GST is a placeholder rule in the database (`private.gst_minor` in `supabase/migrations/20261214000002_availability.sql`): 5% when the nightly price is ₹7,500 or less, 18% above. Confirm it with the resort's accountant before taking bookings.

### Publishing a page (local)

1. `npx supabase db reset` loads demo pages: Home and About (published) and Contact (draft).
2. Sign in at `/admin/login` as an editor, manager or admin, open **CMS**, pick a page.
3. Edit blocks and **Save section**, use **Preview**, then **Publish**. The change is live at once.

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
