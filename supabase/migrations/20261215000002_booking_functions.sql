-- Phase 4: the only way bookings are written (roles doc rule 5 and "Phase 4 booking functions").
-- Placeholder rules until the owner answers (plan "Assumptions"):
--   HOLD_MINUTES      = 15  rooms held while the guest enters details
--   PAYMENT_MINUTES   = 30  then the booking waits this long for payment (Phase 5), or staff confirm it
--   MAX_OPEN_BOOKINGS = 3   per user (hold or pending_payment with an open hold)
-- User-facing errors: 22023 bad input, KR001 sold out, KR002 wrong status, KR003 too many open bookings.

-- ============================================================ helpers (private)
-- One transaction at a time per (room type, night). Taken in date order so two bookings never deadlock.
create function private.lock_nights(p_room_type_id uuid, p_check_in date, p_check_out date)
returns void
language plpgsql volatile set search_path = ''
as $$
declare
  d date;
begin
  for d in select generate_series(p_check_in, p_check_out - 1, interval '1 day')::date order by 1 loop
    perform pg_advisory_xact_lock(hashtextextended(p_room_type_id::text || ':' || d::text, 0));
  end loop;
end;
$$;

create function private.new_booking_reference()
returns text
language plpgsql volatile set search_path = ''
as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';  -- no 0/O, 1/I/L
  ref text;
begin
  loop
    ref := 'KR-' || (select string_agg(substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1), '')
                     from generate_series(1, 6));
    exit when not exists (select 1 from public.bookings where reference = ref);
  end loop;
  return ref;
end;
$$;

-- Locks the nights, checks the offer again under the lock, prices on the server and writes the booking.
create function private.place_booking(
  p_customer_id uuid, p_source_code text, p_rate_plan_id uuid, p_check_in date, p_check_out date,
  p_adults int, p_children int, p_rooms int, p_status public.booking_status, p_hold_minutes int, p_created_by uuid)
returns public.bookings
language plpgsql volatile security definer set search_path = ''
as $$
declare
  plan public.rate_plans;
  rt public.room_types;
  b public.bookings;
  offer_ok boolean;
begin
  select * into plan from public.rate_plans where id = p_rate_plan_id;
  if plan.id is null then
    raise exception 'Choose a room and plan.' using errcode = '22023';
  end if;
  select * into rt from public.room_types where id = plan.room_type_id;

  -- Validates the dates and party with the same messages as the search; locks only valid nights.
  perform count(*) from public.search_availability(p_check_in, p_check_out, p_adults, p_children, p_rooms);
  perform private.lock_nights(rt.id, p_check_in, p_check_out);

  select exists (
    select 1 from public.search_availability(p_check_in, p_check_out, p_adults, p_children, p_rooms) s
    where s.rate_plan_id = p_rate_plan_id
  ) into offer_ok;
  if not offer_ok then
    raise exception 'Sorry, those dates just sold out. Please choose another room or dates.' using errcode = 'KR001';
  end if;

  insert into public.bookings (
    reference, customer_id, source_id, status, room_type_id, rate_plan_id, room_type_name, rate_plan_name, meal_plan,
    cancellation_policy, check_in, check_out, adults, children, rooms_count, subtotal_minor, tax_minor, total_minor,
    confirmed_at, created_by)
  select private.new_booking_reference(), p_customer_id, src.id, p_status, rt.id, plan.id, rt.name, plan.name, plan.meal_plan,
    plan.cancellation_policy, p_check_in, p_check_out, p_adults, p_children, p_rooms,
    t.sub * p_rooms, t.tax * p_rooms, (t.sub + t.tax) * p_rooms,
    case when p_status = 'confirmed' then now() end, p_created_by
  from public.booking_sources src,
       lateral (
         select sum(dr.price_minor)::bigint as sub, sum(private.gst_minor(dr.price_minor, dr.tax_rule))::bigint as tax
         from public.daily_rates dr
         where dr.rate_plan_id = plan.id and dr.stay_date >= p_check_in and dr.stay_date < p_check_out
       ) t
  where src.code = p_source_code
  returning * into b;
  if b.id is null then
    raise exception 'Unknown booking source.' using errcode = '22023';
  end if;

  insert into public.booking_nights (booking_id, stay_date, room_type_id, rooms, price_minor, tax_minor)
  select b.id, dr.stay_date, rt.id, p_rooms, dr.price_minor, private.gst_minor(dr.price_minor, dr.tax_rule)
  from public.daily_rates dr
  where dr.rate_plan_id = plan.id and dr.stay_date >= p_check_in and dr.stay_date < p_check_out;

  if p_status in ('hold', 'pending_payment') then
    insert into public.inventory_holds (booking_id, expires_at) values (b.id, now() + make_interval(mins => p_hold_minutes));
  end if;
  return b;
end;
$$;

create function private.open_hold(p_booking_id uuid)
returns boolean
language sql stable set search_path = ''
as $$
  select exists (select 1 from public.inventory_holds h
                 where h.booking_id = p_booking_id and h.released_at is null and h.expires_at > now());
$$;

-- ============================================================ guest functions
create function public.create_booking_hold(
  p_rate_plan_id uuid, p_check_in date, p_check_out date, p_adults int, p_children int, p_rooms int)
returns table (booking_id uuid, reference text, expires_at timestamptz, total_minor bigint)
language plpgsql volatile security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  b public.bookings;
begin
  if uid is null or not exists (select 1 from public.profiles where id = uid and is_active) then
    raise exception 'Sign in to book.' using errcode = '42501';
  end if;
  -- One open-booking check at a time per user, so parallel requests can't slip past the limit.
  perform pg_advisory_xact_lock(hashtextextended('open-bookings:' || uid::text, 0));
  if (select count(*) from public.bookings ob
      where ob.customer_id = uid and ob.status in ('hold', 'pending_payment') and private.open_hold(ob.id)) >= 3 then
    raise exception 'You already have 3 bookings waiting. Finish or cancel one first.' using errcode = 'KR003';
  end if;

  b := private.place_booking(uid, 'direct', p_rate_plan_id, p_check_in, p_check_out, p_adults, p_children, p_rooms, 'hold', 15, uid);
  return query select b.id, b.reference, h.expires_at, b.total_minor
    from public.inventory_holds h where h.booking_id = b.id;
end;
$$;

create function public.complete_booking(
  p_booking_id uuid, p_guest_name text, p_guest_email text, p_guest_phone text, p_special_requests text)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  b public.bookings;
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
  if char_length(trim(coalesce(p_guest_name, ''))) not between 2 and 100
     or coalesce(p_guest_email, '') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(p_guest_email) > 254
     or coalesce(p_guest_phone, '') !~ '^\+?[0-9][0-9 -]{6,18}$'
     or char_length(coalesce(p_special_requests, '')) > 500 then
    raise exception 'Check your details and try again.' using errcode = '22023';
  end if;

  update public.bookings set status = 'pending_payment', guest_name = trim(p_guest_name), guest_email = trim(p_guest_email),
    guest_phone = trim(p_guest_phone), special_requests = coalesce(trim(p_special_requests), '')
  where id = b.id;
  insert into public.booking_guests (booking_id, full_name, is_lead) values (b.id, trim(p_guest_name), true);
  update public.inventory_holds set expires_at = now() + interval '30 minutes' where booking_id = b.id;
end;
$$;

create function public.cancel_booking(p_booking_id uuid, p_reason text)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  b public.bookings;
  is_staff boolean := public.has_permission('bookings.cancel');
begin
  select * into b from public.bookings where id = p_booking_id for update;
  if b.id is null or not (is_staff or b.customer_id = auth.uid()) then
    raise exception 'Booking not found.' using errcode = '42501';
  end if;
  if b.status = 'cancelled' then
    raise exception 'This booking is already cancelled.' using errcode = 'KR002';
  end if;
  if not (b.status in ('hold', 'pending_payment') or (is_staff and b.status = 'confirmed')) then
    raise exception 'This booking can''t be cancelled now.' using errcode = 'KR002';
  end if;
  if char_length(coalesce(p_reason, '')) > 500 then
    raise exception 'Use at most 500 characters.' using errcode = '22023';
  end if;

  update public.bookings set status = 'cancelled', cancelled_at = now(), cancel_reason = nullif(trim(coalesce(p_reason, '')), '')
  where id = b.id;
  update public.inventory_holds set released_at = now(), release_reason = 'cancelled'
  where booking_id = b.id and released_at is null;
end;
$$;

-- ============================================================ staff
create function public.confirm_booking(p_booking_id uuid, p_note text)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  b public.bookings;
begin
  if not public.has_permission('bookings.update') then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  select * into b from public.bookings where id = p_booking_id for update;
  if b.id is null then
    raise exception 'Booking not found.' using errcode = '22023';
  end if;
  if b.status in ('confirmed', 'checked_in', 'checked_out') then
    raise exception 'This booking is already confirmed.' using errcode = 'KR002';
  end if;
  if b.status not in ('hold', 'pending_payment') then
    raise exception 'This booking can''t be confirmed now.' using errcode = 'KR002';
  end if;
  if not private.open_hold(b.id) then
    raise exception 'This booking has expired. Please search again.' using errcode = 'KR002';
  end if;

  update public.bookings set status = 'confirmed', confirmed_at = now(), staff_note = left(coalesce(trim(p_note), ''), 500)
  where id = b.id;
  update public.inventory_holds set released_at = now(), release_reason = 'converted'
  where booking_id = b.id and released_at is null;
end;
$$;

-- ============================================================ expiry (pg_cron, every minute)
create function private.expire_holds()
returns integer
language plpgsql volatile security definer set search_path = ''
as $$
declare
  n int;
begin
  with gone as (
    update public.inventory_holds h set released_at = now(), release_reason = 'expired'
    from public.bookings b
    where b.id = h.booking_id and h.released_at is null and h.expires_at <= now()
      and b.status in ('hold', 'pending_payment')
    returning h.booking_id
  )
  update public.bookings b set status = 'expired' from gone where b.id = gone.booking_id;
  get diagnostics n = row_count;
  return n;
end;
$$;

-- ============================================================ access
revoke execute on function private.lock_nights(uuid, date, date), private.new_booking_reference(),
  private.place_booking(uuid, text, uuid, date, date, int, int, int, public.booking_status, int, uuid),
  private.open_hold(uuid), private.expire_holds()
  from public, anon, authenticated;

revoke execute on function public.create_booking_hold(uuid, date, date, int, int, int),
  public.complete_booking(uuid, text, text, text, text), public.cancel_booking(uuid, text),
  public.confirm_booking(uuid, text)
  from public, anon;
grant execute on function public.create_booking_hold(uuid, date, date, int, int, int),
  public.complete_booking(uuid, text, text, text, text), public.cancel_booking(uuid, text),
  public.confirm_booking(uuid, text)
  to authenticated, service_role;

create extension if not exists pg_cron;
select cron.schedule('expire-booking-holds', '* * * * *', 'select private.expire_holds()');
