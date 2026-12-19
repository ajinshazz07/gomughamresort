# KovalamResort — Roles and Permissions

Addendum to `KovalamResort_Full_System_Design.pdf` (§10 Security, §14 "Need staff/front-desk roles?").
Every migration in every phase must follow this file. If a table is not listed here, add it here before writing its migration.

## 1. Principles

1. **One role per user**, stored in `public.profiles.role` (`app_role` enum). Users can never write their own role.
2. **Permissions, not role names, in code and policies.** RLS and server code check `has_permission('rates.manage')`, never `role = 'manager'`. Changing what a role can do means changing seed rows, not policies.
3. **One source of truth:** the `public.role_permissions` table. TypeScript reads it through `get_my_permissions()`; it does not keep its own copy of the matrix.
4. **Two layers, both required:** a server-side check in the route handler or server action, *and* RLS in Postgres.
5. **Customers never write booking or payment tables directly.** Those writes go through `security definer` database functions called from server routes (Phase 4/5), or through the service-role client in webhooks.
6. **The service-role key bypasses RLS** and is used only in server code for webhooks, the admin provisioning script, audit-log inserts and staff management.

## 2. Roles

| Role | Who | Login page | Lands on |
|---|---|---|---|
| `customer` | Guests who registered on the website | `/login` | `/my-bookings` |
| `front_desk` | Reception staff: walk-ins, check-in/out, room assignment | `/admin/login` | `/admin/dashboard` |
| `editor` | Marketing: website content, photos, offers, blog | `/admin/login` | `/admin/dashboard` |
| `manager` | Resort manager: rooms, rates, inventory, refunds, reports | `/admin/login` | `/admin/dashboard` |
| `admin` | Owner / technical admin: everything, plus staff, settings and OTA credentials | `/admin/login` | `/admin/dashboard` |

- Every signup gets `customer`. Staff roles are given only by an `admin` (with `staff.manage`) or by `scripts/create-admin.ts`.
- **Admin panel access** = any role other than `customer` (it has `dashboard.view`).
- An admin cannot change their own role, and the last remaining `admin` cannot be demoted or deleted (enforced by a database trigger).
- Deactivating staff: `profiles.is_active = false`. Inactive users have no permissions (`has_permission` returns false) and the admin panel turns them away to `/admin/login?error=forbidden`.

## 3. Permission catalogue and matrix

✓ = granted. `customer` has no catalogue permissions; what a customer can see comes from ownership policies (§5).

| Permission | Meaning | front_desk | editor | manager | admin |
|---|---|:-:|:-:|:-:|:-:|
| `dashboard.view` | Open the admin panel and dashboard | ✓ | ✓ | ✓ | ✓ |
| `cms.view` | See draft and published pages and content | | ✓ | ✓ | ✓ |
| `cms.edit` | Create/edit drafts of pages and sections, facilities (later: offers, blogs, testimonials) | | ✓ | ✓ | ✓ |
| `cms.publish` | Publish/unpublish content | | ✓ | ✓ | ✓ |
| `media.manage` | Upload, replace, delete media | | ✓ | ✓ | ✓ |
| `rooms.view` | See room types and physical rooms | ✓ | ✓ | ✓ | ✓ |
| `rooms.manage` | Create/edit room types and physical rooms | | | ✓ | ✓ |
| `rooms.status` | Set a physical room's status (clean / dirty / out of order) | ✓ | | ✓ | ✓ |
| `rates.view` | See rate plans and daily rates | ✓ | | ✓ | ✓ |
| `rates.manage` | Edit rate plans, daily rates, min stay, CTA, stop-sell | | | ✓ | ✓ |
| `inventory.view` | See the inventory calendar | ✓ | | ✓ | ✓ |
| `inventory.manage` | Change total rooms, out of order, manual adjustments | | | ✓ | ✓ |
| `bookings.view` | See all bookings | ✓ | | ✓ | ✓ |
| `bookings.create` | Create walk-in/phone bookings | ✓ | | ✓ | ✓ |
| `bookings.update` | Edit guest details, assign rooms, check in/out | ✓ | | ✓ | ✓ |
| `bookings.cancel` | Cancel a booking | | | ✓ | ✓ |
| `guests.view` | See guest/customer details | ✓ | | ✓ | ✓ |
| `guests.manage` | Edit guest details | ✓ | | ✓ | ✓ |
| `payments.view` | See payments and refunds | ✓ | | ✓ | ✓ |
| `refunds.create` | Start a refund | | | ✓ | ✓ |
| `ota.view` | See OTA connections, mappings, events, sync logs | | | ✓ | ✓ |
| `ota.sync` | Retry or trigger a sync manually | | | ✓ | ✓ |
| `ota.manage` | Create/edit connections, credentials references, mappings | | | | ✓ |
| `enquiries.view` | See contact-form enquiries | ✓ | | ✓ | ✓ |
| `enquiries.manage` | Mark enquiries as handled | ✓ | | ✓ | ✓ |
| `reports.view` | See revenue/occupancy reports | | | ✓ | ✓ |
| `settings.view` | See site settings | | | ✓ | ✓ |
| `settings.manage` | Change site settings (including sensitive ones) | | | | ✓ |
| `staff.manage` | Create staff, change roles, deactivate | | | | ✓ |
| `audit.view` | Read the admin audit log | | | ✓ | ✓ |

## 4. Database objects (built in Phase 1, migration `20261212000001_foundation.sql`)

```sql
create type public.app_role as enum ('customer','front_desk','editor','manager','admin');

-- profiles: role app_role not null default 'customer', is_active boolean not null default true

create table public.permissions (
  code text primary key,            -- e.g. 'rates.manage'
  description text not null
);

create table public.role_permissions (
  role public.app_role not null,
  permission text not null references public.permissions(code) on delete cascade,
  primary key (role, permission)
);
-- Both tables are seeded inside the migration (not seed.sql) from §3, so every environment matches.
-- A new phase that adds permissions adds them in its own migration.
```

Functions (all `stable`, `security definer`, `set search_path = ''`, `execute` granted to `authenticated` only):

| Function | Returns | Rule |
|---|---|---|
| `current_app_role()` | `app_role` or null | Role of `auth.uid()`; null when signed out |
| `has_permission(p text)` | `boolean` | True when the caller's profile is active and `(role, p)` exists in `role_permissions` |
| `is_admin_panel_user()` | `boolean` | `has_permission('dashboard.view')` |
| `get_my_permissions()` | `text[]` | All permission codes for the caller; used by server code and to build the admin sidebar |

Triggers:

| Trigger | On | Rule |
|---|---|---|
| `on_auth_user_created` | `auth.users` insert | Inserts the profile with `role = 'customer'`; copies only `full_name` and `phone` from metadata |
| `protect_profile_role` | `profiles` update of `role` or `is_active` | `SECURITY INVOKER`. Trusted only when no user is signed in (`auth.uid() is null`) and the caller is `postgres`/`service_role`; otherwise needs `staff.manage` and refuses a change to the caller's own row. Everyone, trusted or not, is refused when it would demote/deactivate the last active `admin` |
| `audit_role_change` | `profiles` update of `role` or `is_active` | Inserts `admin_audit_logs` (`action = 'staff.role_changed'` or `'staff.deactivated'`) with old and new values |

Column grants on `profiles`: `revoke update on profiles from authenticated, anon; grant update (full_name, phone, role, is_active) on profiles to authenticated;`. The `role`/`is_active` columns are guarded by `protect_profile_role` (above), not by the grant. Role changes from the admin panel go through `src/features/admin/services/staff.service.ts`, which checks `staff.manage` and updates **with the signed-in admin's own client**, so RLS and the trigger apply and the audit row records the admin as the actor.

**Policy performance rule:** write permission checks in policies as `(select public.has_permission('x'))` so Postgres runs them once per query, not once per row.

## 5. Table access matrix (RLS)

Legend: **public** = `anon` + `authenticated`; **own** = rows owned by the caller; `perm` = `has_permission('perm')`; **fn** = only through a `security definer` function; **svc** = service role only (no policy for users); — = no access.

| Table | Phase | SELECT | INSERT | UPDATE | DELETE |
|---|---|---|---|---|---|
| `profiles` | 1 | own, or `guests.view` | — (trigger) | own row (`full_name`, `phone`); a guest's `full_name`/`phone` with `guests.manage` (Phase 3); `role`/`is_active` only with `staff.manage`, never on your own row, never removing the last admin (trigger) | — (cascade from auth.users) |
| `permissions`, `role_permissions` | 1 | `dashboard.view` | — (migrations) | — | — |
| `resorts` | 1 | public | `settings.manage` | `settings.manage` | — |
| `admin_audit_logs` | 1 | `audit.view` | svc / triggers | — | — |
| `cms_pages` | 2 | **anon:** only rows with `status='published'`, and only the columns `slug`, `published_content`, `published_at` (column grant). **authenticated:** all rows and columns with `cms.view` | `cms.edit` | `cms.edit`; changing `status`, `published_content` or `published_at` also needs `cms.publish` (trigger `guard_cms_publish`) | `cms.publish` (and only when `status='draft'`) |
| `cms_sections` (draft content) | 2 | `cms.view` (never public: the site reads `cms_pages.published_content`) | `cms.edit` | `cms.edit` | `cms.edit` |
| `facilities` | 2 | public where `is_published`; all with `cms.view` | `cms.edit` | `cms.edit`; changing `is_published` needs `cms.publish` (trigger) | `cms.edit` |
| `media_library` | 2 | public | `media.manage` | `media.manage` | `media.manage`, refused by the app while the item is used by a page, section, facility or setting |
| `enquiries` | Contact form | `enquiries.view` | service role only (the website's `sendEnquiry` action, rate-limited; guests have no insert policy) | `enquiries.manage`: `status`, `handled_by`, `handled_at` only | — |
| `site_settings` | 2 | anon: rows where `is_public`; authenticated: all with `settings.view` | `settings.manage` | `settings.manage` | — (fixed set of keys, seeded by migration) |
| `banners`, `offers`, `blogs`, `faqs`, `testimonials` | later | Not separate tables in v1. Banners are `hero` sections and FAQs are `faq` sections inside pages. Offers, blogs and testimonials come after launch, with the same pattern as `facilities` |  |  |  |
| `room_types` | 3 | public where `active`; all with `rooms.view` | `rooms.manage` | `rooms.manage` | — (set `active=false`) |
| `room_type_images` | 3 | public where the room type is `active`; all with `rooms.view` | `rooms.manage` | `rooms.manage` | `rooms.manage` |
| `rooms` | 3 | `rooms.view` | `rooms.manage` | `rooms.manage`; with only `rooms.status`, just the `status` column, and not to or from `retired` (trigger `guard_room_update`) | — (set status `retired`) |
| `rate_plans` | 3 | **anon:** rows where `active`, only columns `id`, `room_type_id`, `name`, `meal_plan`, `cancellation_policy`, `sort_order` (column grant). **authenticated:** active rows, and all rows with `rates.view` | `rates.manage` | `rates.manage` | — (set `active=false`) |
| `daily_rates` | 3 | `rates.view` (public prices come only from `search_availability`) | `rates.manage` | `rates.manage` | `rates.manage` |
| `daily_inventory` | 3 | `inventory.view` (a missing row means: default for that date) | `inventory.manage` | `inventory.manage` | `inventory.manage` (back to the default) |
| `booking_sources` | 3 | `bookings.view` | — (migration seed) | — | — |
| `private.rate_limits` | 3 | — (private schema) | fn `public.hit_rate_limit`, executable by `service_role` only | fn | fn |
| `inventory_holds` | 4 | own via parent booking (for the countdown), or `bookings.view` (one row per booking: expiry time and release) | fn | fn | — (expire via fn) |
| `bookings` | 4 | own (`customer_id = auth.uid()`), or `bookings.view` | fn only (customer hold/checkout; `bookings.create` for walk-in/phone), svc (OTA, Phase 6) | fn only (status changes: `bookings.update` confirm/assign/check-in/out, `bookings.cancel`; the owner may cancel only while `hold` or `pending_payment`) | — |
| `booking_nights`, `booking_guests`, `booking_rooms` | 4 | own via parent booking, or `bookings.view` (`booking_rooms`: staff only) | fn / svc | fn (`bookings.update`: room assignment) | — |
| `payments` | 5 | own via booking, or `payments.view` | fn (service role only: `record_payment_order`) | fn (service role only: `record_payment_captured`, `record_payment_failed`; `mark_payment_reviewed` needs `refunds.create`) | — |
| `refunds` | 5 | own via payment, or `payments.view` | fn `request_refund` (needs `refunds.create`; locks the payment, refuses more than is left) | fn (service role only: `record_refund_result`) | — |
| `payment_events` | 5 | `payments.view` | svc (webhook: one row per Razorpay event id, for dedupe) | — | — |
| `ota_connections` | 6 | `ota.view` (column `secret_reference` revoked from `authenticated`) | `ota.manage` | `ota.manage` | `ota.manage` |
| `ota_mappings` | 6 | `ota.view` | `ota.manage` | `ota.manage` | `ota.manage` |
| `ota_events`, `ota_sync_logs` | 6 | `ota.view` | svc | svc (retry via server action with `ota.sync`) | — |
| `bookings` OTA columns (`ota_connection_id`, `external_reservation_id`, `ota_payment_model`, `ota_last_event_at`, `overbooked`) | 6 | as `bookings` | written by `ota_apply_reservation` only (service role); never by customers or staff | same | — |

Public pricing and availability: `public.search_availability(check_in date, check_out date, adults int, children int, rooms int)` (Phase 3) is `security definer` and executable by `service_role` only: guests reach it through `GET /api/availability`, which rate-limits by the address the hosting proxy reports (`x-real-ip`, else the last `x-forwarded-for` hop), so the anon key cannot skip the limit. It returns only room type and rate plan IDs and names, the number of rooms left (capped) and calculated totals, never raw inventory or rate rows.

Other Phase 3 functions (all `security definer`, `search_path = ''`, permission checked inside):
- `public.inventory_calendar(room_type_id uuid, from date, to date)`: needs `inventory.view`; per date: total rooms, out of order, adjustment, booked, available.
- `public.list_guests(search text, page int)`: needs `guests.view`; customers with email (from `auth.users`), phone and sign-up date.
- `public.hit_rate_limit(key text, max_hits int, window_seconds int)`: `service_role` only.

Phase 4 booking functions (all `security definer`, `search_path = ''`, permission or ownership checked inside; customers never write booking tables directly, rule 5):
- `public.create_booking_hold(rate_plan_id, check_in, check_out, adults, children, rooms)`: any signed-in active user; locks each (room type, night) in date order, re-prices on the server, refuses when sold out; at most 3 open holds per user.
- `public.complete_booking(booking_id, guest_name, guest_email, guest_phone, special_requests)`: the booking's owner, while the hold is open; `hold` → `pending_payment`.
- `public.cancel_booking(booking_id, reason)`: the owner (only `hold`/`pending_payment`), or `bookings.cancel` (until check-in).
- `public.confirm_booking(booking_id, note)`, `public.assign_booking_rooms(booking_id, room_ids uuid[])`, `public.check_in_booking(booking_id)`, `public.check_out_booking(booking_id)`: `bookings.update`.
- `public.staff_create_booking(...)`: `bookings.create`; walk-in/phone bookings, confirmed at once.
- `private.expire_holds()`: run every minute by `pg_cron`; not callable by `anon`/`authenticated`. Availability already ignores expired holds before the job runs.

Phase 5 payment functions (all `security definer`, `search_path = ''`; `supabase/migrations/20261216000002_payment_functions.sql`). Money is only written by these; the server calls them after checking Razorpay's signature and fetching the payment from Razorpay:
- `public.record_payment_order(booking_id, provider, order_id, amount_minor)`, `public.open_payment_order(booking_id)`: service role only; one open order per booking; opening checkout keeps the rooms at least 15 more minutes (once).
- `public.record_payment_captured(order_id, payment_id, amount_minor, currency, method)`: service role only; locks the payment, then its booking; returns `confirmed`, `already_confirmed`, `late` (booking had expired: flagged `late_payment`) or `mismatch` (flagged `amount_mismatch`). The same payment again changes nothing.
- `public.record_payment_failed(order_id, payment_id, reason)`: service role only; the booking keeps waiting and the guest can try again.
- `public.request_refund(payment_id, amount_minor, reason)`: `refunds.create`; the payment row is locked before the refunded total is summed, so two refunds at once cannot exceed the payment.

Phase 6 OTA functions (all `security definer`, `search_path = ''`):
- `public.ota_apply_reservation(event_id)`: service role only; applies one stored `ota_events` row (new, modified, cancelled) exactly once. Never refuses an OTA reservation because we are sold out: it flags the booking `overbooked`.
- `public.ota_claim_sync_batch(limit)`, `public.ota_finish_sync(id, ok, retryable, response)`, `public.ota_sync_payload(id)`: service role only; the outbound worker's queue (`for update skip locked`, backoff, payload built at send time).
- `public.ota_retry(kind, id)`: `ota.sync`; puts a failed event back to `received` or a failed sync row back to `pending`.
- `public.ota_request_full_sync(connection_id)`: `ota.sync`; queues availability and rates for every mapping across the sync horizon.
- `public.record_refund_result(refund_id, provider_refund_id, status, failure)`: service role only; a processed or failed refund is final; returns true only when it moved to processed (the "refunded" email is sent then).
- `public.mark_payment_reviewed(payment_id)`: `refunds.create`; takes a flagged payment off "Needs attention".
- Changed: `public.confirm_booking(booking_id, note)` now needs a note of at least 3 characters saying how the booking was paid.

## 6. Storage buckets

| Bucket | Public read | Insert / update / delete |
|---|---|---|
| `media` (Phase 2) | yes (public bucket; images only: JPEG, PNG, WebP, AVIF, max 5 MB, enforced by bucket settings) | `has_permission('media.manage')` in `storage.objects` policies scoped to `bucket_id = 'media'` |

No guest documents (IDs, passports) are stored in v1. If they are added later, they go in a private bucket readable only with `guests.view`, after the retention rules (§10 Privacy) are decided.

## 7. API route access

| Route | Check in the handler |
|---|---|
| `GET /api/availability` | public, rate-limited |
| `POST /api/bookings/hold`, `POST /api/bookings` | signed-in user (any role; session cookie or `Authorization: Bearer <access token>`), rate-limited |
| `GET /api/bookings/[id]` | owner, or `bookings.view`; anyone else gets 404 (never reveals that the booking exists) |
| Admin bookings | Server actions: confirm/assign/check-in/out `bookings.update`, cancel `bookings.cancel`, walk-in/phone `bookings.create` |
| `POST /api/payments/order`, `/verify` | owner of the booking |
| Admin payments (`/admin/payments`, booking page **Payments** panel) | Server actions: view, **Check with Razorpay** and **Check refunds with Razorpay** `payments.view`; **Refund** and **Mark as handled** `refunds.create` |
| `POST /api/payments/webhook`, `/api/ota/webhook/[provider]` | provider signature only (no user session) |
| Admin rooms, rates, inventory, guests, CMS | **Server actions, not API routes** (decided in Phase 2). Each action calls `requirePermission(...)`: rooms `rooms.manage` (room status `rooms.status`), rates `rates.manage`, inventory `inventory.manage`, guests `guests.manage`, CMS `cms.edit`/`cms.publish` |
| `POST /api/admin/ota/sync` | `ota.sync` |
| `POST /api/ota/worker` | shared secret header `x-ota-worker-secret` (no user session; called by `pg_cron` through `pg_net`) |
| `GET /api/admin/reports` | `reports.view` |

Admin pages: each `src/app/admin/(panel)/<section>/page.tsx` calls `requirePermission('<section>.view')`. The sidebar shows only the sections the user can view.

## 8. What gets audited

Written to `admin_audit_logs` (by trigger or `logAdminAction`): staff created / role changed / deactivated, rate and inventory changes (one row per bulk edit: room type, rate plan, date range, weekdays, fields changed), room type and rate plan created/changed/deactivated, guest details edited by staff, booking create/confirm/cancel/check-in/check-out/room assignment by staff, refunds (`payment.refund_requested`: reference and amount), payment and refund checks (`payment.checked`, `payment.refunds_checked`) and payments marked handled (`payment.reviewed`), CMS publish/unpublish, media delete, site settings changes, OTA connection and mapping changes, manual OTA syncs (actions `ota.connection_created`, `ota.connection_updated`, `ota.mapping_created`, `ota.mapping_deleted`, `ota.sync_requested`, `ota.retried` with metadata `{ kind, id }`).

## 9. Tests every phase must include

For each new table, the pgTAP file for that phase checks: RLS is enabled; anon gets only the public rows listed in §5; a customer sees only their own rows; and for each permission in that table's row of §5, one role that has it succeeds and one role without it is refused.
