-- Phase 4 review fixes.
-- 1. Until online payment exists (Phase 5), a booking waiting for payment keeps its rooms for 24 hours, not 30 minutes,
--    so staff have time to confirm it (placeholder until the owner decides).
-- 2. Limits enforced in the database, so calling the RPC directly can't skip the API's limits:
--    at most 10 holds a minute and at most 5 rooms waiting (hold or pending payment) per customer.

create or replace function public.create_booking_hold(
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
  -- One open-booking check at a time per user, so parallel requests can't slip past the limits.
  perform pg_advisory_xact_lock(hashtextextended('open-bookings:' || uid::text, 0));
  if not public.hit_rate_limit('db-hold:' || uid::text, 10, 60) then
    raise exception 'Too many booking attempts. Try again in a minute.' using errcode = 'KR003';
  end if;
  if (select count(*) from public.bookings ob
      where ob.customer_id = uid and ob.status in ('hold', 'pending_payment') and private.open_hold(ob.id)) >= 3 then
    raise exception 'You already have 3 bookings waiting. Finish or cancel one first.' using errcode = 'KR003';
  end if;
  if (select coalesce(sum(ob.rooms_count), 0) from public.bookings ob
      where ob.customer_id = uid and ob.status in ('hold', 'pending_payment') and private.open_hold(ob.id)) + coalesce(p_rooms, 0) > 5 then
    raise exception 'You already have 5 rooms waiting. Finish or cancel a booking first.' using errcode = 'KR003';
  end if;

  b := private.place_booking(uid, 'direct', p_rate_plan_id, p_check_in, p_check_out, p_adults, p_children, p_rooms, 'hold', 15, uid);
  return query select b.id, b.reference, h.expires_at, b.total_minor
    from public.inventory_holds h where h.booking_id = b.id;
end;
$$;

create or replace function public.complete_booking(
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
  update public.inventory_holds set expires_at = now() + interval '24 hours' where booking_id = b.id;
end;
$$;

-- create or replace keeps the existing grants (authenticated, service_role; not anon/public).
