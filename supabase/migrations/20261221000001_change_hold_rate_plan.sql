-- Breakfast on the checkout page. A held booking can switch between the rate plans of its own room type (for example
-- Room only <-> Bed and breakfast) while it is still waiting for the guest's details. The booking keeps its reference,
-- its rooms and its hold timer; only the plan, the nightly prices and the totals change. Prices are worked out here,
-- in the database, with the same rules as place_booking, so the app never calculates a price.

-- The plans a held booking could switch to, with the total each would cost for the same dates and rooms.
create function public.quote_hold_rate_plans(p_booking_id uuid)
returns table (
  rate_plan_id uuid, rate_plan_name text, meal_plan public.meal_plan,
  subtotal_minor bigint, tax_minor bigint, total_minor bigint
)
language plpgsql stable security definer set search_path = ''
as $$
declare
  b public.bookings;
  n int;
begin
  select * into b from public.bookings where id = p_booking_id;
  if b.id is null or b.customer_id is distinct from auth.uid() then
    raise exception 'Booking not found.' using errcode = '42501';
  end if;
  n := b.check_out - b.check_in;
  return query
  select rp.id, rp.name, rp.meal_plan,
         (t.sub * b.rooms_count)::bigint, (t.tax * b.rooms_count)::bigint, ((t.sub + t.tax) * b.rooms_count)::bigint
  from public.rate_plans rp
  cross join lateral (
    select sum(dr.price_minor)::bigint as sub,
           sum(private.gst_minor(dr.price_minor, dr.tax_rule))::bigint as tax,
           count(dr.price_minor) as priced,
           bool_and(not dr.stop_sell) as sellable
    from public.daily_rates dr
    where dr.rate_plan_id = rp.id and dr.stay_date >= b.check_in and dr.stay_date < b.check_out
  ) t
  join public.daily_rates arr on arr.rate_plan_id = rp.id and arr.stay_date = b.check_in
  where rp.room_type_id = b.room_type_id and rp.active
    and t.priced = n and t.sellable
    and not arr.closed_to_arrival and arr.min_stay <= n
  order by rp.sort_order, rp.name;
end;
$$;

create function public.change_hold_rate_plan(p_booking_id uuid, p_rate_plan_id uuid)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  b public.bookings;
  q record;
  plan public.rate_plans;
begin
  select * into b from public.bookings where id = p_booking_id for update;
  if b.id is null or b.customer_id is distinct from auth.uid() then
    raise exception 'Booking not found.' using errcode = '42501';
  end if;
  if b.status <> 'hold' then
    raise exception 'This booking is no longer waiting for your details.' using errcode = 'KR002';
  end if;
  if not private.open_hold(b.id) then
    raise exception 'This booking has expired. Please search again.' using errcode = 'KR002';
  end if;

  select * into q from public.quote_hold_rate_plans(b.id) s where s.rate_plan_id = p_rate_plan_id;
  if q.rate_plan_id is null then
    raise exception 'That option isn''t available for these dates.' using errcode = '22023';
  end if;
  select * into plan from public.rate_plans where id = p_rate_plan_id;

  update public.bookings
  set rate_plan_id = plan.id, rate_plan_name = plan.name, meal_plan = plan.meal_plan,
      cancellation_policy = plan.cancellation_policy,
      subtotal_minor = q.subtotal_minor, tax_minor = q.tax_minor, total_minor = q.total_minor
  where id = b.id;

  delete from public.booking_nights where booking_id = b.id;
  insert into public.booking_nights (booking_id, stay_date, room_type_id, rooms, price_minor, tax_minor)
  select b.id, dr.stay_date, b.room_type_id, b.rooms_count, dr.price_minor, private.gst_minor(dr.price_minor, dr.tax_rule)
  from public.daily_rates dr
  where dr.rate_plan_id = plan.id and dr.stay_date >= b.check_in and dr.stay_date < b.check_out;
end;
$$;

revoke execute on function public.quote_hold_rate_plans(uuid), public.change_hold_rate_plan(uuid, uuid) from public, anon;
grant execute on function public.quote_hold_rate_plans(uuid), public.change_hold_rate_plan(uuid, uuid) to authenticated, service_role;
