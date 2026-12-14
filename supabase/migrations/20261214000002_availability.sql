-- Phase 3: availability and prices are calculated here, never stored (spec §7).
--   available(room_type, date) = total_rooms (or physical rooms) - out_of_order + manual_adjustment - booked
--   A stay uses nights check_in <= stay_date < check_out; every night must have enough rooms and a price.
-- Access rules: docs/architecture/roles-and-permissions.md §5 ("Other Phase 3 functions").

-- ============================================================ helpers (private)
create function private.resort_today()
returns date
language sql stable set search_path = ''
as $$
  select (now() at time zone 'Asia/Kolkata')::date;
$$;

-- GST on hotel rooms, per night (placeholder slabs; confirm with the owner's accountant):
-- price <= ₹7,500 → 5%; above → 18%. Rounded to whole paise.
create function private.gst_minor(price_minor integer, tax_rule text)
returns integer
language sql immutable set search_path = ''
as $$
  select case
    when tax_rule = 'none' then 0
    when price_minor <= 750000 then round(price_minor * 5 / 100.0)::int
    else round(price_minor * 18 / 100.0)::int
  end;
$$;

-- Rooms already sold or held for a night. Phase 4 replaces this with booking nights and holds.
create function private.booked_rooms(p_room_type_id uuid, p_stay_date date)
returns integer
language sql stable set search_path = ''
as $$
  select 0;
$$;

create function private.physical_rooms(p_room_type_id uuid)
returns integer
language sql stable set search_path = ''
as $$
  select count(*)::int from public.rooms where room_type_id = p_room_type_id and status <> 'retired';
$$;

create function private.available_rooms(p_room_type_id uuid, p_stay_date date)
returns integer
language sql stable set search_path = ''
as $$
  select greatest(0,
    coalesce(i.total_rooms, private.physical_rooms(p_room_type_id))
    - coalesce(i.out_of_order, 0)
    + coalesce(i.manual_adjustment, 0)
    - private.booked_rooms(p_room_type_id, p_stay_date))::int
  from (select 1) one
  left join public.daily_inventory i on i.room_type_id = p_room_type_id and i.stay_date = p_stay_date;
$$;

revoke execute on function private.resort_today(), private.gst_minor(integer, text),
  private.booked_rooms(uuid, date), private.physical_rooms(uuid), private.available_rooms(uuid, date)
  from public, anon, authenticated;

-- ============================================================ public search (anon)
create function public.search_availability(p_check_in date, p_check_out date, p_adults int, p_children int, p_rooms int)
returns table (
  room_type_id uuid, room_type_name text, room_type_slug text,
  rate_plan_id uuid, rate_plan_name text, meal_plan public.meal_plan,
  nights int, rooms_left int, subtotal_minor bigint, tax_minor bigint, total_minor bigint
)
language plpgsql stable security definer set search_path = ''
as $$
declare
  today date := private.resort_today();
  n int;
begin
  if p_check_in is null or p_check_out is null or p_check_out <= p_check_in then
    raise exception 'Check-out must be after check-in.' using errcode = '22023';
  end if;
  if p_check_in < today then
    raise exception 'Check-in can''t be in the past.' using errcode = '22023';
  end if;
  n := p_check_out - p_check_in;
  if n > 30 then
    raise exception 'Stays can be at most 30 nights.' using errcode = '22023';
  end if;
  if p_check_in > today + 365 then
    raise exception 'Bookings open up to 365 days ahead.' using errcode = '22023';
  end if;
  if p_rooms is null or p_rooms not between 1 and 5 then
    raise exception 'Choose 1 to 5 rooms.' using errcode = '22023';
  end if;
  if p_adults is null or p_adults < p_rooms then
    raise exception 'Each room needs at least one adult.' using errcode = '22023';
  end if;
  if p_adults > 20 or p_children is null or p_children not between 0 and 20 then
    raise exception 'Choose up to 20 adults and 20 children.' using errcode = '22023';
  end if;

  return query
  with nights as (
    select (p_check_in + g)::date as d from generate_series(0, n - 1) g
  ),
  cand as (
    select rt.id as rt_id, rt.name as rt_name, rt.slug as rt_slug, rt.sort_order as rt_sort,
           rp.id as rp_id, rp.name as rp_name, rp.meal_plan as rp_meal, rp.sort_order as rp_sort
    from public.room_types rt
    join public.rate_plans rp on rp.room_type_id = rt.id
    where rt.active and rp.active
      and p_adults <= rt.max_adults * p_rooms
      and p_children <= rt.max_children * p_rooms
      and p_adults + p_children <= rt.max_occupancy * p_rooms
  ),
  per_night as (
    select c.*, nt.d, dr.price_minor, dr.tax_rule, dr.stop_sell,
           private.available_rooms(c.rt_id, nt.d) as avail
    from cand c
    cross join nights nt
    left join public.daily_rates dr on dr.rate_plan_id = c.rp_id and dr.stay_date = nt.d
  ),
  priced as (
    select pn.rt_id, pn.rt_name, pn.rt_slug, pn.rt_sort, pn.rp_id, pn.rp_name, pn.rp_meal, pn.rp_sort,
           sum(pn.price_minor)::bigint * p_rooms as subtotal,
           sum(private.gst_minor(pn.price_minor, pn.tax_rule))::bigint * p_rooms as tax,
           min(pn.avail) as min_avail
    from per_night pn
    group by pn.rt_id, pn.rt_name, pn.rt_slug, pn.rt_sort, pn.rp_id, pn.rp_name, pn.rp_meal, pn.rp_sort
    having count(pn.price_minor) = n
       and bool_and(not pn.stop_sell)
       and min(pn.avail) >= p_rooms
  )
  select p.rt_id, p.rt_name, p.rt_slug, p.rp_id, p.rp_name, p.rp_meal,
         n, least(p.min_avail, 10)::int, p.subtotal, p.tax, p.subtotal + p.tax
  from priced p
  join public.daily_rates arr on arr.rate_plan_id = p.rp_id and arr.stay_date = p_check_in
  where not arr.closed_to_arrival and arr.min_stay <= n
  order by p.rt_sort, p.rt_name, p.subtotal + p.tax, p.rp_sort;
end;
$$;
revoke execute on function public.search_availability(date, date, int, int, int) from public;
grant execute on function public.search_availability(date, date, int, int, int) to anon, authenticated, service_role;

-- ============================================================ inventory calendar (inventory.view)
create function public.inventory_calendar(p_room_type_id uuid, p_from date, p_to date)
returns table (
  stay_date date, total_rooms int, is_default_total boolean, out_of_order int,
  manual_adjustment int, booked int, available int
)
language plpgsql stable security definer set search_path = ''
as $$
declare
  physical int;
begin
  if not public.has_permission('inventory.view') then
    raise exception 'not allowed to view inventory' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 92 then
    raise exception 'Choose a range of up to 93 days.' using errcode = '22023';
  end if;
  physical := private.physical_rooms(p_room_type_id);

  return query
  select g.d,
         coalesce(i.total_rooms::int, physical),
         i.total_rooms is null,
         coalesce(i.out_of_order::int, 0),
         coalesce(i.manual_adjustment::int, 0),
         private.booked_rooms(p_room_type_id, g.d),
         private.available_rooms(p_room_type_id, g.d)
  from (select (p_from + x)::date as d from generate_series(0, p_to - p_from) x) g
  left join public.daily_inventory i on i.room_type_id = p_room_type_id and i.stay_date = g.d
  order by g.d;
end;
$$;
revoke execute on function public.inventory_calendar(uuid, date, date) from public, anon;
grant execute on function public.inventory_calendar(uuid, date, date) to authenticated, service_role;

-- ============================================================ guests (guests.view)
create function public.list_guests(p_search text default '', p_page int default 1, p_id uuid default null)
returns table (id uuid, full_name text, email text, phone text, created_at timestamptz, total_count bigint)
language plpgsql stable security definer set search_path = ''
as $$
declare
  pattern text := '%' || replace(replace(replace(coalesce(trim(p_search), ''), '\', '\\'), '%', '\%'), '_', '\_') || '%';
begin
  if not public.has_permission('guests.view') then
    raise exception 'not allowed to view guests' using errcode = '42501';
  end if;

  return query
  select p.id, p.full_name, u.email::text, p.phone, p.created_at, count(*) over ()
  from public.profiles p
  join auth.users u on u.id = p.id
  where p.role = 'customer'
    and (p_id is null or p.id = p_id)
    and (p.full_name ilike pattern or u.email::text ilike pattern or p.phone ilike pattern
         or coalesce(trim(p_search), '') = '')
  order by p.created_at desc, p.id
  limit 25 offset (greatest(coalesce(p_page, 1), 1) - 1) * 25;
end;
$$;
revoke execute on function public.list_guests(text, int, uuid) from public, anon;
grant execute on function public.list_guests(text, int, uuid) to authenticated, service_role;

-- ============================================================ rate limiting (service role only)
create table private.rate_limits (
  key text not null,
  window_start timestamptz not null,
  hits int not null default 0,
  primary key (key, window_start)
);
revoke all on private.rate_limits from public, anon, authenticated;

create function public.hit_rate_limit(p_key text, p_max int, p_window_seconds int)
returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  w timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  n int;
begin
  delete from private.rate_limits where window_start < now() - interval '1 day';
  insert into private.rate_limits as r (key, window_start, hits) values (p_key, w, 1)
  on conflict (key, window_start) do update set hits = r.hits + 1
  returning r.hits into n;
  return n <= p_max;
end;
$$;
revoke execute on function public.hit_rate_limit(text, int, int) from public, anon, authenticated;
grant execute on function public.hit_rate_limit(text, int, int) to service_role;
