-- Phase 6: the outbound sync queue. Changes to bookings, holds, inventory and rates queue rows in
-- ota_sync_logs (merged per connection, action and room type or rate plan); a worker claims, sends and
-- finishes them. Payloads are built at send time, so nothing stale is ever sent.
-- OTA_HORIZON_DAYS is 365: availability and rates are pushed for today .. today + 365.

-- One pending row per (connection, action, room type, rate plan); 'sending' rows don't count, so an edit made
-- while a push is in flight queues a fresh pending row.
create unique index ota_sync_logs_pending_key on public.ota_sync_logs
  (connection_id, action, room_type_id, (coalesce(rate_plan_id, '00000000-0000-0000-0000-000000000000'::uuid)))
  where status = 'pending';

create function private.queue_ota_sync(p_action text, p_room_type_id uuid, p_rate_plan_id uuid, p_from date, p_to date)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_from date := greatest(p_from, private.resort_today());
  v_to date := least(p_to, private.resort_today() + 365);
begin
  if v_from > v_to then
    return;
  end if;
  insert into public.ota_sync_logs (connection_id, action, room_type_id, rate_plan_id, date_from, date_to)
  select distinct m.connection_id, p_action, p_room_type_id,
    case when p_action = 'rates' then p_rate_plan_id end, v_from, v_to
  from public.ota_mappings m
  join public.ota_connections c on c.id = m.connection_id and c.status = 'active'
  where m.room_type_id = p_room_type_id
    and (p_action <> 'rates' or m.rate_plan_id = p_rate_plan_id)
  on conflict (connection_id, action, room_type_id, (coalesce(rate_plan_id, '00000000-0000-0000-0000-000000000000'::uuid)))
    where status = 'pending'
  do update set date_from = least(public.ota_sync_logs.date_from, excluded.date_from),
                date_to = greatest(public.ota_sync_logs.date_to, excluded.date_to);
end;
$$;

-- ============================================================ triggers (statement level: one call per statement)
create function private.ota_queue_nights_added()
returns trigger language plpgsql volatile security definer set search_path = ''
as $$
declare r record;
begin
  for r in select room_type_id, min(stay_date) as d1, max(stay_date) as d2 from new_rows group by room_type_id loop
    perform private.queue_ota_sync('availability', r.room_type_id, null, r.d1, r.d2);
  end loop;
  return null;
end;
$$;
create trigger ota_queue_nights_added after insert on public.booking_nights
  referencing new table as new_rows for each statement execute function private.ota_queue_nights_added();

create function private.ota_queue_nights_removed()
returns trigger language plpgsql volatile security definer set search_path = ''
as $$
declare r record;
begin
  for r in select room_type_id, min(stay_date) as d1, max(stay_date) as d2 from old_rows group by room_type_id loop
    perform private.queue_ota_sync('availability', r.room_type_id, null, r.d1, r.d2);
  end loop;
  return null;
end;
$$;
create trigger ota_queue_nights_removed after delete on public.booking_nights
  referencing old table as old_rows for each statement execute function private.ota_queue_nights_removed();

-- A booking changing status can take or free its nights.
create function private.ota_queue_booking_status()
returns trigger language plpgsql volatile security definer set search_path = ''
as $$
declare r record;
begin
  for r in
    select n.room_type_id, min(n.stay_date) as d1, max(n.stay_date) as d2
    from new_rows nb
    join old_rows ob on ob.id = nb.id and ob.status is distinct from nb.status
    join public.booking_nights n on n.booking_id = nb.id
    group by n.room_type_id
  loop
    perform private.queue_ota_sync('availability', r.room_type_id, null, r.d1, r.d2);
  end loop;
  return null;
end;
$$;
create trigger ota_queue_booking_status after update on public.bookings
  referencing old table as old_rows new table as new_rows for each statement execute function private.ota_queue_booking_status();

-- A released hold gives its nights back.
create function private.ota_queue_hold_released()
returns trigger language plpgsql volatile security definer set search_path = ''
as $$
declare r record;
begin
  for r in
    select n.room_type_id, min(n.stay_date) as d1, max(n.stay_date) as d2
    from new_rows nh
    join old_rows oh on oh.booking_id = nh.booking_id and oh.released_at is null and nh.released_at is not null
    join public.booking_nights n on n.booking_id = nh.booking_id
    group by n.room_type_id
  loop
    perform private.queue_ota_sync('availability', r.room_type_id, null, r.d1, r.d2);
  end loop;
  return null;
end;
$$;
create trigger ota_queue_hold_released after update on public.inventory_holds
  referencing old table as old_rows new table as new_rows for each statement execute function private.ota_queue_hold_released();

create function private.ota_queue_inventory_changed()
returns trigger language plpgsql volatile security definer set search_path = ''
as $$
declare r record;
begin
  for r in select room_type_id, min(stay_date) as d1, max(stay_date) as d2 from new_rows group by room_type_id loop
    perform private.queue_ota_sync('availability', r.room_type_id, null, r.d1, r.d2);
  end loop;
  return null;
end;
$$;
create trigger ota_queue_inventory_inserted after insert on public.daily_inventory
  referencing new table as new_rows for each statement execute function private.ota_queue_inventory_changed();
create trigger ota_queue_inventory_updated after update on public.daily_inventory
  referencing new table as new_rows for each statement execute function private.ota_queue_inventory_changed();

create function private.ota_queue_rates_changed()
returns trigger language plpgsql volatile security definer set search_path = ''
as $$
declare r record;
begin
  for r in
    select rp.room_type_id, nr.rate_plan_id, min(nr.stay_date) as d1, max(nr.stay_date) as d2
    from new_rows nr join public.rate_plans rp on rp.id = nr.rate_plan_id
    group by rp.room_type_id, nr.rate_plan_id
  loop
    perform private.queue_ota_sync('rates', r.room_type_id, r.rate_plan_id, r.d1, r.d2);
  end loop;
  return null;
end;
$$;
create trigger ota_queue_rates_inserted after insert on public.daily_rates
  referencing new table as new_rows for each statement execute function private.ota_queue_rates_changed();
create trigger ota_queue_rates_updated after update on public.daily_rates
  referencing new table as new_rows for each statement execute function private.ota_queue_rates_changed();

-- Deleting a rate or an inventory override changes what is for sale, so it is pushed too.
create function private.ota_queue_inventory_deleted()
returns trigger language plpgsql volatile security definer set search_path = ''
as $$
declare r record;
begin
  for r in select room_type_id, min(stay_date) as d1, max(stay_date) as d2 from old_rows group by room_type_id loop
    perform private.queue_ota_sync('availability', r.room_type_id, null, r.d1, r.d2);
  end loop;
  return null;
end;
$$;
create trigger ota_queue_inventory_deleted after delete on public.daily_inventory
  referencing old table as old_rows for each statement execute function private.ota_queue_inventory_deleted();

create function private.ota_queue_rates_deleted()
returns trigger language plpgsql volatile security definer set search_path = ''
as $$
declare r record;
begin
  for r in
    select rp.room_type_id, o.rate_plan_id, min(o.stay_date) as d1, max(o.stay_date) as d2
    from old_rows o join public.rate_plans rp on rp.id = o.rate_plan_id
    group by rp.room_type_id, o.rate_plan_id
  loop
    perform private.queue_ota_sync('rates', r.room_type_id, r.rate_plan_id, r.d1, r.d2);
  end loop;
  return null;
end;
$$;
create trigger ota_queue_rates_deleted after delete on public.daily_rates
  referencing old table as old_rows for each statement execute function private.ota_queue_rates_deleted();

-- Adding, changing or retiring a physical room changes the room count for the whole horizon.
create function private.ota_queue_rooms_new()
returns trigger language plpgsql volatile security definer set search_path = ''
as $$
declare r record;
begin
  for r in select distinct room_type_id from new_rows loop
    perform private.queue_ota_sync('availability', r.room_type_id, null, private.resort_today(), private.resort_today() + 365);
  end loop;
  return null;
end;
$$;
create function private.ota_queue_rooms_old()
returns trigger language plpgsql volatile security definer set search_path = ''
as $$
declare r record;
begin
  for r in select distinct room_type_id from old_rows loop
    perform private.queue_ota_sync('availability', r.room_type_id, null, private.resort_today(), private.resort_today() + 365);
  end loop;
  return null;
end;
$$;
create trigger ota_queue_rooms_inserted after insert on public.rooms
  referencing new table as new_rows for each statement execute function private.ota_queue_rooms_new();
create trigger ota_queue_rooms_updated after update on public.rooms
  referencing new table as new_rows for each statement execute function private.ota_queue_rooms_new();
create trigger ota_queue_rooms_deleted after delete on public.rooms
  referencing old table as old_rows for each statement execute function private.ota_queue_rooms_old();

-- ============================================================ worker functions
-- Claims due rows. A row left in 'sending' for over 10 minutes (the worker died) is taken again. A key that
-- already has a live 'sending' row waits, so an older payload can never arrive after a newer one. Paused
-- connections send nothing.
create function public.ota_claim_sync_batch(p_limit int)
returns setof public.ota_sync_logs
language plpgsql volatile security definer set search_path = ''
as $$
begin
  return query
  with due as (
    select l.id from public.ota_sync_logs l
    join public.ota_connections c on c.id = l.connection_id and c.status = 'active'
    where ((l.status = 'pending' and l.next_attempt_at <= now())
        or (l.status = 'sending' and l.updated_at < now() - interval '10 minutes'))
      and not exists (
        select 1 from public.ota_sync_logs s
        where s.id <> l.id and s.status = 'sending' and s.updated_at >= now() - interval '10 minutes'
          and s.connection_id = l.connection_id and s.action = l.action and s.room_type_id = l.room_type_id
          and coalesce(s.rate_plan_id, '00000000-0000-0000-0000-000000000000'::uuid) = coalesce(l.rate_plan_id, '00000000-0000-0000-0000-000000000000'::uuid))
    order by l.next_attempt_at
    limit greatest(p_limit, 0)
    for update of l skip locked
  )
  update public.ota_sync_logs l set status = 'sending'
  from due where l.id = due.id
  returning l.*;
end;
$$;

-- ok -> sent; retryable failure -> pending with backoff 1, 2, 4 ... 60 minutes, up to 8 retries; otherwise failed.
create function public.ota_finish_sync(p_id uuid, p_ok boolean, p_retryable boolean, p_response text)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  r public.ota_sync_logs;
begin
  select * into r from public.ota_sync_logs where id = p_id and status = 'sending' for update;
  if r.id is null then
    return;
  end if;
  if p_ok then
    update public.ota_sync_logs set status = 'sent', response_summary = left(p_response, 500) where id = p_id;
    update public.ota_connections set last_sync_at = now() where id = r.connection_id;
  elsif p_retryable and r.retry_count < 8 then
    -- An edit made while this push was in flight queued a newer pending row for the same key: fold this row's
    -- dates into it (keeping the later backoff) instead of clashing with the one-pending-row index.
    update public.ota_sync_logs n
    set date_from = least(n.date_from, r.date_from), date_to = greatest(n.date_to, r.date_to),
        retry_count = greatest(n.retry_count, r.retry_count + 1),
        next_attempt_at = greatest(n.next_attempt_at, now() + least(power(2, r.retry_count), 60) * interval '1 minute'),
        response_summary = left(p_response, 500)
    where n.status = 'pending' and n.id <> r.id and n.connection_id = r.connection_id and n.action = r.action
      and n.room_type_id = r.room_type_id
      and coalesce(n.rate_plan_id, '00000000-0000-0000-0000-000000000000'::uuid) = coalesce(r.rate_plan_id, '00000000-0000-0000-0000-000000000000'::uuid);
    if found then
      delete from public.ota_sync_logs where id = p_id;
    else
      update public.ota_sync_logs
      set status = 'pending', retry_count = r.retry_count + 1,
          next_attempt_at = now() + least(power(2, r.retry_count), 60) * interval '1 minute',
          response_summary = left(p_response, 500)
      where id = p_id;
    end if;
  else
    update public.ota_sync_logs set status = 'failed', response_summary = left(p_response, 500) where id = p_id;
  end if;
end;
$$;

-- Built when called, from live data: available is never negative (an overbooked night is sent as 0).
create function public.ota_sync_payload(p_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  r public.ota_sync_logs;
  c public.ota_connections;
  v_from date;
  v_maps jsonb;
  v_days jsonb;
begin
  select * into r from public.ota_sync_logs where id = p_id;
  if r.id is null then
    raise exception 'Sync row not found.' using errcode = '22023';
  end if;
  select * into c from public.ota_connections where id = r.connection_id;
  v_from := greatest(r.date_from, private.resort_today());

  select coalesce(jsonb_agg(jsonb_build_object('externalRoomId', m.external_room_id, 'externalRateId', m.external_rate_id)
                            order by m.external_room_id, m.external_rate_id), '[]'::jsonb)
  into v_maps
  from public.ota_mappings m
  where m.connection_id = r.connection_id and m.room_type_id = r.room_type_id
    and (r.action = 'availability' or m.rate_plan_id = r.rate_plan_id);

  if r.action = 'availability' then
    select coalesce(jsonb_agg(jsonb_build_object('date', g.d, 'available', greatest(private.available_rooms(r.room_type_id, g.d), 0))
                              order by g.d), '[]'::jsonb)
    into v_days
    from (select generate_series(v_from, r.date_to, interval '1 day')::date as d) g;
  else
    -- Every day in the range: a day with no rate cannot be sold here, so it is sent closed.
    select coalesce(jsonb_agg(jsonb_build_object('date', g.d, 'priceMinor', coalesce(dr.price_minor, 0), 'minStay', coalesce(dr.min_stay, 1),
                              'closedToArrival', coalesce(dr.closed_to_arrival, false), 'stopSell', coalesce(dr.stop_sell, dr.id is null))
                              order by g.d), '[]'::jsonb)
    into v_days
    from (select generate_series(v_from, r.date_to, interval '1 day')::date as d) g
    left join public.daily_rates dr on dr.rate_plan_id = r.rate_plan_id and dr.stay_date = g.d;
  end if;

  return jsonb_build_object('action', r.action, 'connectionId', c.id, 'propertyExternalId', c.property_external_id,
                            'mappings', v_maps, 'days', v_days);
end;
$$;

create function public.ota_request_full_sync(p_connection_id uuid)
returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  r record;
begin
  if not public.has_permission('ota.sync') then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.ota_connections where id = p_connection_id) then
    raise exception 'Connection not found.' using errcode = '22023';
  end if;
  for r in select distinct room_type_id from public.ota_mappings where connection_id = p_connection_id loop
    perform private.queue_ota_sync('availability', r.room_type_id, null, private.resort_today(), private.resort_today() + 365);
  end loop;
  for r in select room_type_id, rate_plan_id from public.ota_mappings where connection_id = p_connection_id loop
    perform private.queue_ota_sync('rates', r.room_type_id, r.rate_plan_id, private.resort_today(), private.resort_today() + 365);
  end loop;
  return (select count(*)::int from public.ota_sync_logs where connection_id = p_connection_id and status = 'pending');
end;
$$;

-- ============================================================ access
revoke execute on function private.queue_ota_sync(text, uuid, uuid, date, date),
  private.ota_queue_nights_added(), private.ota_queue_nights_removed(), private.ota_queue_booking_status(),
  private.ota_queue_hold_released(), private.ota_queue_inventory_changed(), private.ota_queue_rates_changed(),
  private.ota_queue_inventory_deleted(), private.ota_queue_rates_deleted(), private.ota_queue_rooms_new(), private.ota_queue_rooms_old()
  from public, anon, authenticated;
revoke execute on function public.ota_claim_sync_batch(int), public.ota_finish_sync(uuid, boolean, boolean, text),
  public.ota_sync_payload(uuid) from public, anon, authenticated;
grant execute on function public.ota_claim_sync_batch(int), public.ota_finish_sync(uuid, boolean, boolean, text),
  public.ota_sync_payload(uuid) to service_role;
revoke execute on function public.ota_request_full_sync(uuid) from public, anon;
grant execute on function public.ota_request_full_sync(uuid) to authenticated, service_role;
