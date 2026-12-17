-- Phase 6: apply one stored OTA event (new, modified, cancelled) to our bookings, exactly once.
-- The event's payload is the internal format (src/services/ota/reservation-schema.ts). The function never
-- refuses an OTA reservation because we are sold out: it records the booking and flags it overbooked.
-- Anything it cannot store comes back as a 'failed' event with a readable outcome, never as an exception.

-- An OTA can sell a room for nothing (a comp, or a pay-at-property rate it does not report): the stay must still
-- be recorded and block the room, so a night may cost 0.
alter table public.booking_nights drop constraint booking_nights_price_minor_check;
alter table public.booking_nights add constraint booking_nights_price_minor_check check (price_minor >= 0);

create function public.ota_apply_reservation(p_event_id uuid)
returns table (status text, outcome text, booking_id uuid)
language plpgsql volatile security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  ev public.ota_events;
  p jsonb;
  v_kind text;
  v_res text;
  v_status text := 'failed';
  v_outcome text := '';
  v_booking uuid;
  bk public.bookings;
  m public.ota_mappings;
  rt public.room_types;
  plan public.rate_plans;
  src public.booking_sources;
  v_in date;
  v_out date;
  v_nights int;
  v_rooms int;
  v_adults int;
  v_children int;
  v_total bigint;
  v_tax bigint;
  v_over boolean;
  v_at timestamptz;
  v_guest text;
  v_model text;
  v_rt uuid;
begin
  select * into ev from public.ota_events e where e.id = p_event_id for update;
  if ev.id is null then
    raise exception 'Event not found.' using errcode = '22023';
  end if;
  -- Already applied (a redelivery that raced the first, or a staff retry that raced a redelivery): report what
  -- is stored instead of applying again, which would overwrite the real result with "Already imported.".
  if ev.processing_status <> 'received' then
    return query select ev.processing_status, coalesce(ev.outcome, ''), ev.booking_id;
    return;
  end if;
  p := ev.payload;
  v_kind := p->>'kind';
  v_res := p->>'externalReservationId';

  <<run>>
  begin
    if v_kind is null or v_kind not in ('new', 'modified', 'cancelled') then
      v_outcome := 'Unknown event kind: ' || coalesce(v_kind, 'none') || '.';
      exit run;
    end if;
    if coalesce(v_res, '') = '' then
      v_outcome := 'Reservation ID is missing.';
      exit run;
    end if;
    v_at := (p->>'occurredAt')::timestamptz;
    if v_at is null then
      v_outcome := 'Event time is missing.';
      exit run;
    end if;

    -- One reservation at a time, so two events for it can never interleave.
    perform pg_advisory_xact_lock(hashtextextended('ota:' || ev.connection_id::text || ':' || v_res, 0));
    select * into bk from public.bookings x
    where x.ota_connection_id = ev.connection_id and x.external_reservation_id = v_res for update;

    -- ------------------------------------------------ cancelled (needs no mapping or amounts)
    if v_kind = 'cancelled' then
      if bk.id is null then
        v_outcome := 'Reservation not found yet.';
        exit run;
      end if;
      v_booking := bk.id;
      if bk.status = 'cancelled' then
        v_status := 'ignored';
        v_outcome := 'Already cancelled.';
        exit run;
      end if;
      select * into src from public.booking_sources s where s.id = bk.source_id;
      update public.bookings x
      set status = 'cancelled', cancelled_at = now(), cancel_reason = 'Cancelled on ' || src.name,
          ota_last_event_at = greatest(coalesce(x.ota_last_event_at, v_at), v_at)
      where x.id = bk.id;
      v_status := 'processed';
      v_outcome := 'Cancelled ' || bk.reference || '.';
      exit run;
    end if;

    -- ------------------------------------------------ state checks
    if v_kind = 'new' and bk.id is not null then
      v_booking := bk.id;
      v_status := 'ignored';
      v_outcome := 'Already imported.';
      exit run;
    end if;
    if v_kind = 'modified' then
      if bk.id is null then
        v_outcome := 'Reservation not found yet.';
        exit run;
      end if;
      v_booking := bk.id;
      if bk.ota_last_event_at is not null and v_at <= bk.ota_last_event_at then
        v_status := 'ignored';
        v_outcome := 'Older than the last change applied.';
        exit run;
      end if;
      if bk.status = 'cancelled' then
        v_outcome := 'Reservation is cancelled.';
        exit run;
      end if;
    end if;

    -- ------------------------------------------------ what we can hold
    select * into m from public.ota_mappings x
    where x.connection_id = ev.connection_id and x.external_room_id = p->>'externalRoomId' and x.external_rate_id = p->>'externalRateId';
    if m.id is null then
      v_outcome := 'Room or rate not mapped: ' || coalesce(p->>'externalRoomId', '') || '/' || coalesce(p->>'externalRateId', '') || '.';
      exit run;
    end if;
    if p->>'currency' is distinct from 'INR' then
      v_outcome := 'Currency ' || coalesce(p->>'currency', 'unknown') || ' is not supported.';
      exit run;
    end if;
    v_in := (p->>'checkIn')::date;
    v_out := (p->>'checkOut')::date;
    v_rooms := (p->>'rooms')::int;
    v_adults := (p->>'adults')::int;
    v_children := coalesce((p->>'children')::int, 0);
    v_total := (p->>'totalMinor')::bigint;
    v_tax := (p->>'taxMinor')::bigint;
    v_model := p->>'paymentModel';
    if v_in is null or v_out is null then
      v_outcome := 'Reservation dates are missing.';
      exit run;
    end if;
    if v_out <= v_in then
      v_outcome := 'Check-out must be after check-in.';
      exit run;
    end if;
    v_nights := v_out - v_in;
    if v_rooms is null or v_rooms < 1 then
      v_outcome := 'OTA reservation has no rooms.';
      exit run;
    end if;
    if v_rooms > 5 then
      v_outcome := 'OTA reservation has ' || v_rooms || ' rooms; at most 5 are supported.';
      exit run;
    end if;
    if v_nights > 30 then
      v_outcome := 'OTA reservation has ' || v_nights || ' nights; at most 30 are supported.';
      exit run;
    end if;
    if v_adults is null or v_adults < 1 then
      v_outcome := 'OTA reservation has no adults.';
      exit run;
    end if;
    if v_adults > 20 then
      v_outcome := 'OTA reservation has ' || v_adults || ' adults; at most 20 are supported.';
      exit run;
    end if;
    if v_children < 0 or v_children > 20 then
      v_outcome := 'OTA reservation has ' || v_children || ' children; at most 20 are supported.';
      exit run;
    end if;
    v_guest := nullif(trim(p#>>'{guest,name}'), '');
    if v_guest is null then
      v_outcome := 'Guest name is missing.';
      exit run;
    end if;
    if v_total is null or v_tax is null or v_total < 0 or v_tax < 0 then
      v_outcome := 'Amounts are missing or negative.';
      exit run;
    end if;
    if v_tax > v_total then
      v_outcome := 'Tax is more than the total.';
      exit run;
    end if;
    if v_model is null or v_model not in ('ota_collect', 'pay_at_property') then
      v_outcome := 'Payment model is missing.';
      exit run;
    end if;
    select * into rt from public.room_types x where x.id = m.room_type_id;
    select * into plan from public.rate_plans x where x.id = m.rate_plan_id;

    -- ------------------------------------------------ new
    if v_kind = 'new' then
      select * into src from public.booking_sources s where s.code = p->>'channel';
      if src.id is null then
        v_outcome := 'Unknown channel: ' || coalesce(p->>'channel', 'none') || '.';
        exit run;
      end if;
      perform private.lock_nights(m.room_type_id, v_in, v_out);
      v_over := exists (
        select 1 from generate_series(v_in, v_out - 1, interval '1 day') g(d)
        where private.available_rooms(m.room_type_id, g.d::date) < v_rooms);

      insert into public.bookings (
        reference, customer_id, source_id, status, room_type_id, rate_plan_id, room_type_name, rate_plan_name, meal_plan,
        cancellation_policy, check_in, check_out, adults, children, rooms_count, subtotal_minor, tax_minor, total_minor,
        guest_name, guest_email, guest_phone, confirmed_at,
        ota_connection_id, external_reservation_id, ota_payment_model, ota_last_event_at, overbooked)
      values (
        private.new_booking_reference(), null, src.id, 'confirmed', rt.id, plan.id, rt.name, plan.name, plan.meal_plan,
        plan.cancellation_policy, v_in, v_out, v_adults, v_children, v_rooms, v_total - v_tax, v_tax, v_total,
        left(v_guest, 100), left(nullif(trim(p#>>'{guest,email}'), ''), 254), left(nullif(trim(p#>>'{guest,phone}'), ''), 20), now(),
        ev.connection_id, v_res, v_model, v_at, v_over)
      returning * into bk;
      v_booking := bk.id;

      insert into public.booking_nights (booking_id, stay_date, room_type_id, rooms, price_minor, tax_minor)
      select bk.id, v_in + g.i, rt.id, v_rooms,
        ((v_total - v_tax) / v_nights + case when g.i = v_nights - 1 then (v_total - v_tax) - ((v_total - v_tax) / v_nights) * v_nights else 0 end)::int,
        (v_tax / v_nights + case when g.i = v_nights - 1 then v_tax - (v_tax / v_nights) * v_nights else 0 end)::int
      from generate_series(0, v_nights - 1) g(i);

      v_status := 'processed';
      v_outcome := 'Imported as ' || bk.reference || '.' || case when v_over then ' Overbooked: check availability.' else '' end;
      exit run;
    end if;

    -- ------------------------------------------------ modified
    -- Lock old and new nights, one room type at a time in id order, so two edits cannot deadlock.
    for v_rt in select distinct x from (values (bk.room_type_id), (m.room_type_id)) t(x) order by x loop
      perform private.lock_nights(v_rt, least(bk.check_in, v_in), greatest(bk.check_out, v_out));
    end loop;
    delete from public.booking_nights n where n.booking_id = bk.id;
    -- Counted without this booking, because its nights are out until they are re-inserted below.
    v_over := exists (
      select 1 from generate_series(v_in, v_out - 1, interval '1 day') g(d)
      where private.available_rooms(m.room_type_id, g.d::date) < v_rooms);
    update public.bookings x
    set room_type_id = rt.id, rate_plan_id = plan.id, room_type_name = rt.name, rate_plan_name = plan.name,
        meal_plan = plan.meal_plan, cancellation_policy = plan.cancellation_policy,
        check_in = v_in, check_out = v_out, adults = v_adults, children = v_children, rooms_count = v_rooms,
        subtotal_minor = v_total - v_tax, tax_minor = v_tax, total_minor = v_total,
        ota_payment_model = v_model, ota_last_event_at = v_at, overbooked = v_over
    where x.id = bk.id;
    insert into public.booking_nights (booking_id, stay_date, room_type_id, rooms, price_minor, tax_minor)
    select bk.id, v_in + g.i, rt.id, v_rooms,
      ((v_total - v_tax) / v_nights + case when g.i = v_nights - 1 then (v_total - v_tax) - ((v_total - v_tax) / v_nights) * v_nights else 0 end)::int,
      (v_tax / v_nights + case when g.i = v_nights - 1 then v_tax - (v_tax / v_nights) * v_nights else 0 end)::int
    from generate_series(0, v_nights - 1) g(i);
    v_status := 'processed';
    v_outcome := 'Updated ' || bk.reference || '.' || case when v_over then ' Overbooked: check availability.' else '' end;
  exception
    when check_violation or not_null_violation or numeric_value_out_of_range or invalid_text_representation
      or invalid_datetime_format or datetime_field_overflow or string_data_right_truncation or invalid_parameter_value then
      -- the block's writes are rolled back; the event keeps a readable reason
      v_status := 'failed';
      v_booking := null;
      v_outcome := 'Reservation data was rejected: ' || sqlerrm;
  end;

  update public.ota_events e
  set processing_status = v_status, outcome = left(v_outcome, 200), attempts = e.attempts + 1,
      processed_at = now(), booking_id = coalesce(v_booking, e.booking_id)
  where e.id = ev.id;
  return query select v_status, v_outcome, v_booking;
end;
$$;

revoke execute on function public.ota_apply_reservation(uuid) from public, anon, authenticated;
grant execute on function public.ota_apply_reservation(uuid) to service_role;
