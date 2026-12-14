-- Phase 3: room types, physical rooms, rate plans, daily rates, daily inventory, booking sources.
-- Access rules: docs/architecture/roles-and-permissions.md §5 (Phase 3 rows).
-- Availability is never stored: it is calculated in 20261214000002_availability.sql.

-- ============================================================ helpers
-- The single resort (Phase 0 assumption). Used as a column default, so callable by authenticated.
create function private.default_resort_id()
returns uuid
language sql stable set search_path = ''
as $$
  select id from public.resorts order by created_at limit 1;
$$;
revoke execute on function private.default_resort_id() from public, anon;
grant execute on function private.default_resort_id() to authenticated, service_role;

create function private.valid_amenities(a text[])
returns boolean
language sql immutable set search_path = ''
as $$
  select coalesce(array_length(a, 1), 0) <= 30
     and not exists (select 1 from unnest(a) x where x is null or char_length(x) not between 1 and 40);
$$;

create type public.meal_plan as enum ('room_only', 'breakfast', 'half_board', 'full_board');
create type public.room_status as enum ('clean', 'dirty', 'out_of_order', 'retired');

-- ============================================================ tables
create table public.room_types (
  id uuid primary key default gen_random_uuid(),
  resort_id uuid not null default private.default_resort_id() references public.resorts on delete restrict,
  name text not null check (char_length(name) between 1 and 80),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 60),
  description text not null default '' check (char_length(description) <= 2000),
  max_adults int not null check (max_adults between 1 and 10),
  max_children int not null default 0 check (max_children between 0 and 10),
  max_occupancy int not null check (max_occupancy between 1 and 12),
  amenities text[] not null default '{}' check (private.valid_amenities(amenities)),
  sort_order int not null default 0 check (sort_order between 0 and 999),
  active boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (max_occupancy between max_adults and max_adults + max_children)
);

create table public.room_type_images (
  room_type_id uuid not null references public.room_types on delete cascade,
  media_id uuid not null references public.media_library on delete restrict,
  sort_order int not null default 0,
  primary key (room_type_id, media_id)
);
create index room_type_images_media_idx on public.room_type_images (media_id);

create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  resort_id uuid not null default private.default_resort_id() references public.resorts on delete restrict,
  room_type_id uuid not null references public.room_types on delete restrict,
  room_number text not null check (char_length(room_number) between 1 and 10),
  floor text not null default '' check (char_length(floor) <= 20),
  status public.room_status not null default 'clean',
  notes text not null default '' check (char_length(notes) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (resort_id, room_number)
);
create index rooms_room_type_idx on public.rooms (room_type_id);

create table public.rate_plans (
  id uuid primary key default gen_random_uuid(),
  room_type_id uuid not null references public.room_types on delete restrict,
  name text not null check (char_length(name) between 1 and 60),
  meal_plan public.meal_plan not null default 'room_only',
  cancellation_policy text not null default '' check (char_length(cancellation_policy) <= 1000),
  sort_order int not null default 0 check (sort_order between 0 and 999),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index rate_plans_room_type_idx on public.rate_plans (room_type_id);

create table public.daily_rates (
  id uuid primary key default gen_random_uuid(),
  rate_plan_id uuid not null references public.rate_plans on delete cascade,
  stay_date date not null,
  price_minor integer not null check (price_minor between 100 and 100000000),
  tax_rule text not null default 'gst_hotel' check (tax_rule in ('gst_hotel', 'none')),
  min_stay smallint not null default 1 check (min_stay between 1 and 30),
  closed_to_arrival boolean not null default false,
  stop_sell boolean not null default false,
  updated_by uuid default auth.uid() references public.profiles on delete set null,
  updated_at timestamptz not null default now(),
  unique (rate_plan_id, stay_date)
);

create table public.daily_inventory (
  id uuid primary key default gen_random_uuid(),
  room_type_id uuid not null references public.room_types on delete cascade,
  stay_date date not null,
  total_rooms smallint check (total_rooms >= 0), -- null = number of physical rooms that are not retired
  out_of_order smallint not null default 0 check (out_of_order >= 0),
  manual_adjustment smallint not null default 0 check (manual_adjustment between -50 and 50),
  updated_by uuid default auth.uid() references public.profiles on delete set null,
  updated_at timestamptz not null default now(),
  unique (room_type_id, stay_date)
);

create table public.booking_sources (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null
);
insert into public.booking_sources (code, name) values
  ('direct', 'Website'), ('walk_in', 'Walk-in'), ('phone', 'Phone'),
  ('booking_com', 'Booking.com'), ('agoda', 'Agoda'), ('expedia', 'Expedia'), ('makemytrip', 'MakeMyTrip');

create trigger set_updated_at before update on public.room_types for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.rooms for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.rate_plans for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.daily_rates for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.daily_inventory for each row execute function private.set_updated_at();

-- ============================================================ room status guard
-- With only rooms.status, a user may change just the status, and never to or from 'retired'.
-- SECURITY INVOKER so has_permission sees the real caller.
create function private.guard_room_update()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if private.is_trusted_caller() or public.has_permission('rooms.manage') then
    return new;
  end if;
  if new.id is distinct from old.id
     or new.resort_id is distinct from old.resort_id
     or new.room_type_id is distinct from old.room_type_id
     or new.room_number is distinct from old.room_number
     or new.floor is distinct from old.floor
     or new.notes is distinct from old.notes
     or new.created_at is distinct from old.created_at then
    raise exception 'only the room status can be changed without rooms.manage' using errcode = '42501';
  end if;
  if (new.status = 'retired' or old.status = 'retired') and new.status is distinct from old.status then
    raise exception 'retiring a room needs rooms.manage' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger guard_room_update
  before update on public.rooms
  for each row execute function private.guard_room_update();

-- ============================================================ CMS: room cards section
alter table public.cms_sections drop constraint cms_sections_section_type_check;
alter table public.cms_sections add constraint cms_sections_section_type_check
  check (section_type in ('hero', 'text', 'image', 'gallery', 'faq', 'cta', 'facilities', 'room_cards'));

-- ============================================================ media usage (+ room types)
create or replace function public.media_usage(p_media_id uuid)
returns table (kind text, label text)
language sql stable set search_path = ''
as $$
  select 'page', p.title from public.cms_pages p
  where p.og_image_id = p_media_id or p.published_content::text like '%' || p_media_id::text || '%'
  union
  select 'section', p.title from public.cms_sections s join public.cms_pages p on p.id = s.page_id
  where s.content_json::text like '%' || p_media_id::text || '%'
  union
  select 'facility', f.name from public.facilities f where f.image_id = p_media_id
  union
  select 'setting', st.setting_key from public.site_settings st where st.setting_value = p_media_id::text
  union
  select 'room type', rt.name from public.room_type_images ri join public.room_types rt on rt.id = ri.room_type_id
  where ri.media_id = p_media_id;
$$;

-- ============================================================ grants
revoke all on public.room_types, public.room_type_images, public.rooms, public.rate_plans,
  public.daily_rates, public.daily_inventory, public.booking_sources from anon, authenticated;

grant select on public.room_types, public.room_type_images to anon;
grant select, insert, update on public.room_types to authenticated;
grant select, insert, update, delete on public.room_type_images to authenticated;
grant select, insert, update on public.rooms to authenticated;
grant select (id, room_type_id, name, meal_plan, cancellation_policy, sort_order) on public.rate_plans to anon;
grant select, insert, update on public.rate_plans to authenticated;
grant select, insert, update, delete on public.daily_rates to authenticated;
grant select, insert, update, delete on public.daily_inventory to authenticated;
grant select on public.booking_sources to authenticated;

-- ============================================================ RLS
alter table public.room_types enable row level security;
alter table public.room_type_images enable row level security;
alter table public.rooms enable row level security;
alter table public.rate_plans enable row level security;
alter table public.daily_rates enable row level security;
alter table public.daily_inventory enable row level security;
alter table public.booking_sources enable row level security;

-- room_types
create policy room_types_select_anon on public.room_types
  for select to anon using (active);
create policy room_types_select on public.room_types
  for select to authenticated using (active or (select public.has_permission('rooms.view')));
create policy room_types_insert on public.room_types
  for insert to authenticated with check ((select public.has_permission('rooms.manage')));
create policy room_types_update on public.room_types
  for update to authenticated
  using ((select public.has_permission('rooms.manage')))
  with check ((select public.has_permission('rooms.manage')));

-- room_type_images (visible when the room type is visible)
create policy room_type_images_select on public.room_type_images
  for select to anon, authenticated
  using (exists (select 1 from public.room_types rt where rt.id = room_type_id));
create policy room_type_images_insert on public.room_type_images
  for insert to authenticated with check ((select public.has_permission('rooms.manage')));
create policy room_type_images_update on public.room_type_images
  for update to authenticated
  using ((select public.has_permission('rooms.manage')))
  with check ((select public.has_permission('rooms.manage')));
create policy room_type_images_delete on public.room_type_images
  for delete to authenticated using ((select public.has_permission('rooms.manage')));

-- rooms
create policy rooms_select on public.rooms
  for select to authenticated using ((select public.has_permission('rooms.view')));
create policy rooms_insert on public.rooms
  for insert to authenticated with check ((select public.has_permission('rooms.manage')));
create policy rooms_update on public.rooms
  for update to authenticated
  using ((select public.has_permission('rooms.manage')) or (select public.has_permission('rooms.status')))
  with check ((select public.has_permission('rooms.manage')) or (select public.has_permission('rooms.status')));

-- rate_plans
create policy rate_plans_select_anon on public.rate_plans
  for select to anon using (active);
create policy rate_plans_select on public.rate_plans
  for select to authenticated using (active or (select public.has_permission('rates.view')));
create policy rate_plans_insert on public.rate_plans
  for insert to authenticated with check ((select public.has_permission('rates.manage')));
create policy rate_plans_update on public.rate_plans
  for update to authenticated
  using ((select public.has_permission('rates.manage')))
  with check ((select public.has_permission('rates.manage')));

-- daily_rates
create policy daily_rates_select on public.daily_rates
  for select to authenticated using ((select public.has_permission('rates.view')));
create policy daily_rates_insert on public.daily_rates
  for insert to authenticated with check ((select public.has_permission('rates.manage')));
create policy daily_rates_update on public.daily_rates
  for update to authenticated
  using ((select public.has_permission('rates.manage')))
  with check ((select public.has_permission('rates.manage')));
create policy daily_rates_delete on public.daily_rates
  for delete to authenticated using ((select public.has_permission('rates.manage')));

-- daily_inventory
create policy daily_inventory_select on public.daily_inventory
  for select to authenticated using ((select public.has_permission('inventory.view')));
create policy daily_inventory_insert on public.daily_inventory
  for insert to authenticated with check ((select public.has_permission('inventory.manage')));
create policy daily_inventory_update on public.daily_inventory
  for update to authenticated
  using ((select public.has_permission('inventory.manage')))
  with check ((select public.has_permission('inventory.manage')));
create policy daily_inventory_delete on public.daily_inventory
  for delete to authenticated using ((select public.has_permission('inventory.manage')));

-- booking_sources (seeded above; read-only)
create policy booking_sources_select on public.booking_sources
  for select to authenticated using ((select public.has_permission('bookings.view')));

-- ============================================================ profiles: staff edit guest details
-- protect_profile_role (Phase 1) still refuses role/is_active changes without staff.manage.
create policy profiles_update_guest on public.profiles
  for update to authenticated
  using (role = 'customer' and (select public.has_permission('guests.manage')))
  with check (role = 'customer' and (select public.has_permission('guests.manage')));
