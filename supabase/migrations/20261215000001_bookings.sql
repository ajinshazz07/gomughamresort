-- Phase 4: bookings, their nights, guests, assigned rooms and inventory holds.
-- Access rules: docs/architecture/roles-and-permissions.md §5 (Phase 4 rows). Customers and staff never
-- write these tables directly: every write goes through the security definer functions of Phase 4 (rule 5).

create type public.booking_status as enum
  ('hold', 'pending_payment', 'confirmed', 'cancelled', 'failed', 'expired', 'checked_in', 'checked_out');

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique check (reference ~ '^KR-[A-Z0-9]{6}$'),
  resort_id uuid not null default private.default_resort_id() references public.resorts (id),
  customer_id uuid references public.profiles (id) on delete set null,
  source_id uuid not null references public.booking_sources (id),
  status public.booking_status not null,
  room_type_id uuid not null references public.room_types (id),
  rate_plan_id uuid not null references public.rate_plans (id),
  -- snapshots: what the guest booked, even if the room type or plan changes later
  room_type_name text not null,
  rate_plan_name text not null,
  meal_plan public.meal_plan not null,
  cancellation_policy text not null default '',
  check_in date not null,
  check_out date not null,
  adults int not null check (adults between 1 and 20),
  children int not null default 0 check (children between 0 and 20),
  rooms_count int not null check (rooms_count between 1 and 5),
  subtotal_minor bigint not null check (subtotal_minor >= 0),
  tax_minor bigint not null check (tax_minor >= 0),
  total_minor bigint not null check (total_minor = subtotal_minor + tax_minor),
  currency text not null default 'INR' check (currency = 'INR'),
  guest_name text check (char_length(guest_name) <= 100),
  guest_email text check (char_length(guest_email) <= 254),
  guest_phone text check (char_length(guest_phone) <= 20),
  special_requests text not null default '' check (char_length(special_requests) <= 500),
  staff_note text not null default '' check (char_length(staff_note) <= 500),
  cancel_reason text check (char_length(cancel_reason) <= 500),
  confirmed_at timestamptz,
  cancelled_at timestamptz,
  checked_in_at timestamptz,
  checked_out_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (check_out > check_in and check_out - check_in <= 30)
);

create table public.booking_nights (
  booking_id uuid not null references public.bookings (id) on delete cascade,
  stay_date date not null,
  room_type_id uuid not null references public.room_types (id),
  rooms int not null check (rooms between 1 and 5),
  price_minor int not null check (price_minor > 0),  -- per room
  tax_minor int not null check (tax_minor >= 0),     -- per room
  primary key (booking_id, stay_date)
);

create table public.booking_guests (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete cascade,
  full_name text not null check (char_length(full_name) between 1 and 100),
  is_lead boolean not null default false
);

create table public.booking_rooms (
  booking_id uuid not null references public.bookings (id) on delete cascade,
  room_id uuid not null references public.rooms (id),
  assigned_by uuid references public.profiles (id) on delete set null,
  assigned_at timestamptz not null default now(),
  primary key (booking_id, room_id)
);

-- One row per booking that holds inventory while the guest finishes (and, from Phase 5, pays).
create table public.inventory_holds (
  booking_id uuid primary key references public.bookings (id) on delete cascade,
  expires_at timestamptz not null,
  released_at timestamptz,
  release_reason text check (release_reason in ('converted', 'cancelled', 'expired')),
  check ((released_at is null) = (release_reason is null))
);

create index booking_nights_type_date_idx on public.booking_nights (room_type_id, stay_date);
create index bookings_customer_idx on public.bookings (customer_id, created_at desc);
create index bookings_check_in_idx on public.bookings (check_in);
create index bookings_status_idx on public.bookings (status);
create index booking_guests_booking_idx on public.booking_guests (booking_id);
create index booking_rooms_room_idx on public.booking_rooms (room_id);
create index inventory_holds_open_idx on public.inventory_holds (expires_at) where released_at is null;

create trigger set_updated_at before update on public.bookings for each row execute function private.set_updated_at();

-- ============================================================ live availability
-- Phase 3 left the "booked" term at 0. A night is taken by confirmed and checked-in bookings, and by
-- held or unpaid bookings only while their hold is open: an expired hold frees rooms at once, even
-- before private.expire_holds() marks it.
create or replace function private.booked_rooms(p_room_type_id uuid, p_stay_date date)
returns integer
language sql stable set search_path = ''
as $$
  select coalesce(sum(n.rooms), 0)::int
  from public.booking_nights n
  join public.bookings b on b.id = n.booking_id
  where n.room_type_id = p_room_type_id
    and n.stay_date = p_stay_date
    and (
      b.status in ('confirmed', 'checked_in')
      or (b.status in ('hold', 'pending_payment') and exists (
        select 1 from public.inventory_holds h
        where h.booking_id = b.id and h.released_at is null and h.expires_at > now()))
    );
$$;
revoke execute on function private.booked_rooms(uuid, date) from public, anon, authenticated;

-- ============================================================ access (§5)
alter table public.bookings enable row level security;
alter table public.booking_nights enable row level security;
alter table public.booking_guests enable row level security;
alter table public.booking_rooms enable row level security;
alter table public.inventory_holds enable row level security;

revoke all on public.bookings, public.booking_nights, public.booking_guests, public.booking_rooms, public.inventory_holds
  from public, anon, authenticated;
grant select on public.bookings, public.booking_nights, public.booking_guests, public.booking_rooms, public.inventory_holds
  to authenticated;
grant all on public.bookings, public.booking_nights, public.booking_guests, public.booking_rooms, public.inventory_holds
  to service_role;

create policy bookings_select on public.bookings for select to authenticated
  using (customer_id = (select auth.uid()) or (select public.has_permission('bookings.view')));

create policy booking_nights_select on public.booking_nights for select to authenticated
  using (exists (select 1 from public.bookings b where b.id = booking_id));  -- RLS on bookings decides

create policy booking_guests_select on public.booking_guests for select to authenticated
  using (exists (select 1 from public.bookings b where b.id = booking_id));

create policy booking_rooms_select on public.booking_rooms for select to authenticated
  using ((select public.has_permission('bookings.view')));

create policy inventory_holds_select on public.inventory_holds for select to authenticated
  using ((select public.has_permission('bookings.view')));
