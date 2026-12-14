-- Phase 4: front-desk work — walk-in/phone bookings, room assignment, check-in and check-out.
-- Every status change locks the booking row first, so two staff clicking at once change it once.

create function public.staff_create_booking(
  p_rate_plan_id uuid, p_check_in date, p_check_out date, p_adults int, p_children int, p_rooms int,
  p_source_code text, p_guest_name text, p_guest_email text, p_guest_phone text, p_special_requests text,
  p_customer_id uuid default null)
returns table (booking_id uuid, reference text)
language plpgsql volatile security definer set search_path = ''
as $$
declare
  b public.bookings;
begin
  if not public.has_permission('bookings.create') then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if p_source_code is null or p_source_code not in ('walk_in', 'phone') then
    raise exception 'Choose Walk-in or Phone.' using errcode = '22023';
  end if;
  if char_length(trim(coalesce(p_guest_name, ''))) not between 2 and 100
     or coalesce(p_guest_phone, '') !~ '^\+?[0-9][0-9 -]{6,18}$'
     or (nullif(trim(coalesce(p_guest_email, '')), '') is not null
         and (p_guest_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(p_guest_email) > 254))
     or char_length(coalesce(p_special_requests, '')) > 500 then
    raise exception 'Check the guest''s details and try again.' using errcode = '22023';
  end if;
  if p_customer_id is not null and not exists (select 1 from public.profiles where id = p_customer_id and role = 'customer') then
    raise exception 'That guest account was not found.' using errcode = '22023';
  end if;

  b := private.place_booking(p_customer_id, p_source_code, p_rate_plan_id, p_check_in, p_check_out,
                             p_adults, p_children, p_rooms, 'confirmed', 0, auth.uid());
  update public.bookings set guest_name = trim(p_guest_name), guest_email = nullif(trim(coalesce(p_guest_email, '')), ''),
    guest_phone = trim(p_guest_phone), special_requests = coalesce(trim(p_special_requests), '')
  where id = b.id;
  insert into public.booking_guests (booking_id, full_name, is_lead) values (b.id, trim(p_guest_name), true);
  return query select b.id, b.reference;
end;
$$;

create function public.assign_booking_rooms(p_booking_id uuid, p_room_ids uuid[])
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  b public.bookings;
  wanted uuid[] := array(select distinct unnest(coalesce(p_room_ids, '{}')));
  clash text;
begin
  if not public.has_permission('bookings.update') then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  select * into b from public.bookings where id = p_booking_id for update;
  if b.id is null then
    raise exception 'Booking not found.' using errcode = '22023';
  end if;
  if b.status not in ('confirmed', 'checked_in') then
    raise exception 'Rooms can be assigned only to confirmed or checked-in bookings.' using errcode = 'KR002';
  end if;
  if cardinality(wanted) <> b.rooms_count then
    raise exception 'Choose exactly % room%.', b.rooms_count, case when b.rooms_count = 1 then '' else 's' end using errcode = '22023';
  end if;
  if (select count(*) from public.rooms r
      where r.id = any (wanted) and r.room_type_id = b.room_type_id and r.status <> 'retired') <> cardinality(wanted) then
    raise exception 'Choose rooms of this room type that are in use.' using errcode = '22023';
  end if;

  -- Same room, overlapping stay, another live booking. Lock the rooms so two assignments can't race.
  perform 1 from public.rooms where id = any (wanted) order by id for update;
  select r.room_number into clash
  from public.booking_rooms br
  join public.bookings o on o.id = br.booking_id
  join public.rooms r on r.id = br.room_id
  where br.room_id = any (wanted) and o.id <> b.id and o.status in ('confirmed', 'checked_in')
    and o.check_in < b.check_out and b.check_in < o.check_out
  order by r.room_number
  limit 1;
  if clash is not null then
    raise exception 'Room % is already given to another booking on those dates.', clash using errcode = 'KR002';
  end if;

  delete from public.booking_rooms where booking_id = b.id and not (room_id = any (wanted));
  insert into public.booking_rooms (booking_id, room_id, assigned_by)
  select b.id, w, auth.uid() from unnest(wanted) w
  on conflict (booking_id, room_id) do nothing;
end;
$$;

create function public.check_in_booking(p_booking_id uuid)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  b public.bookings;
  today date := private.resort_today();
begin
  if not public.has_permission('bookings.update') then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  select * into b from public.bookings where id = p_booking_id for update;
  if b.id is null then
    raise exception 'Booking not found.' using errcode = '22023';
  end if;
  if b.status <> 'confirmed' then
    raise exception 'Only confirmed bookings can be checked in.' using errcode = 'KR002';
  end if;
  if (select count(*) from public.booking_rooms where booking_id = b.id) <> b.rooms_count then
    raise exception 'Assign rooms before check-in.' using errcode = 'KR002';
  end if;
  if today < b.check_in or today >= b.check_out then
    raise exception 'Check-in opens on the arrival date.' using errcode = 'KR002';
  end if;
  update public.bookings set status = 'checked_in', checked_in_at = now() where id = b.id;
end;
$$;

create function public.check_out_booking(p_booking_id uuid)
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
  if b.status <> 'checked_in' then
    raise exception 'Only checked-in bookings can be checked out.' using errcode = 'KR002';
  end if;
  update public.bookings set status = 'checked_out', checked_out_at = now() where id = b.id;
  update public.rooms set status = 'dirty'
  where id in (select room_id from public.booking_rooms where booking_id = b.id) and status <> 'retired';
end;
$$;

revoke execute on function
  public.staff_create_booking(uuid, date, date, int, int, int, text, text, text, text, text, uuid),
  public.assign_booking_rooms(uuid, uuid[]), public.check_in_booking(uuid), public.check_out_booking(uuid)
  from public, anon;
grant execute on function
  public.staff_create_booking(uuid, date, date, int, int, int, text, text, text, text, text, uuid),
  public.assign_booking_rooms(uuid, uuid[]), public.check_in_booking(uuid), public.check_out_booking(uuid)
  to authenticated, service_role;
