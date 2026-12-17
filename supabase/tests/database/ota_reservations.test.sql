-- Phase 6 Task 3: applying an OTA reservation (new, modified, cancelled) exactly once.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- ---------------------------------------------------------------- setup (as postgres)
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at) values
  ('00000000-0000-0000-0000-000000000000','c9000000-0000-0000-0000-00000000000a','authenticated','authenticated','rv-a@test.local','{"full_name":"Admin"}',now(),now());
update public.profiles set role = 'admin' where id = 'c9000000-0000-0000-0000-00000000000a';

-- T1 has 3 rooms, T2 has 1 room
insert into public.room_types (id, name, slug, max_adults, max_children, max_occupancy, active) values
  ('a9000000-0000-0000-0000-000000000001', 'Rv T1', 'pgtap-rv-1', 2, 1, 3, true),
  ('a9000000-0000-0000-0000-000000000002', 'Rv T2', 'pgtap-rv-2', 2, 1, 3, true);
insert into public.rooms (room_type_id, room_number, status) values
  ('a9000000-0000-0000-0000-000000000001', 'V1-1', 'clean'), ('a9000000-0000-0000-0000-000000000001', 'V1-2', 'clean'),
  ('a9000000-0000-0000-0000-000000000001', 'V1-3', 'clean'), ('a9000000-0000-0000-0000-000000000002', 'V2-1', 'clean');
insert into public.rate_plans (id, room_type_id, name) values
  ('e9000000-0000-0000-0000-000000000001', 'a9000000-0000-0000-0000-000000000001', 'Plan 1'),
  ('e9000000-0000-0000-0000-000000000002', 'a9000000-0000-0000-0000-000000000002', 'Plan 2');
insert into public.ota_connections (id, provider, name, property_external_id, secret_reference)
values ('f9000000-0000-0000-0000-000000000001', 'fake', 'Fake CM', 'PROP-R', 'OTA_FAKE_SECRET');
insert into public.ota_mappings (connection_id, room_type_id, rate_plan_id, external_room_id, external_rate_id) values
  ('f9000000-0000-0000-0000-000000000001', 'a9000000-0000-0000-0000-000000000001', 'e9000000-0000-0000-0000-000000000001', 'R1', 'P1'),
  ('f9000000-0000-0000-0000-000000000001', 'a9000000-0000-0000-0000-000000000002', 'e9000000-0000-0000-0000-000000000002', 'R2', 'P2');

-- a website booking holds T2's only room on days 5..7
with b as (
  insert into public.bookings (reference, source_id, status, room_type_id, rate_plan_id, room_type_name, rate_plan_name, meal_plan,
    check_in, check_out, adults, children, rooms_count, subtotal_minor, tax_minor, total_minor)
  values ('KR-RV0001', (select id from public.booking_sources where code = 'direct'), 'confirmed',
    'a9000000-0000-0000-0000-000000000002', 'e9000000-0000-0000-0000-000000000002', 'Rv T2', 'Plan 2', 'room_only',
    private.resort_today() + 5, private.resort_today() + 8, 2, 0, 1, 3000, 0, 3000) returning id)
insert into public.booking_nights (booking_id, stay_date, room_type_id, rooms, price_minor, tax_minor)
select b.id, private.resort_today() + g, 'a9000000-0000-0000-0000-000000000002', 1, 1000, 0 from b, generate_series(5, 7) g;

create temp table h (k text primary key, id uuid);
grant all on h to authenticated;
create function pg_temp.d(n int) returns date language sql stable security definer as $$ select private.resort_today() + n $$;
grant execute on function pg_temp.d(int) to authenticated;
-- stores an event in the internal format (what the Task 4 service writes)
create function pg_temp.ev(k text, kind text, res text, occurred text default '2026-12-17T10:00:00Z',
  room text default 'R1', rate text default 'P1', ci int default 5, co int default 8, rooms int default 1,
  total bigint default 1000001, tax bigint default 0, cur text default 'INR', guest text default 'Asha Nair') returns void language sql as $$
  with e as (
    insert into public.ota_events (connection_id, external_event_id, event_type, payload)
    values ('f9000000-0000-0000-0000-000000000001', k, kind, jsonb_build_object(
      'externalEventId', k, 'kind', kind, 'externalReservationId', res, 'channel', 'booking_com', 'occurredAt', occurred,
      'externalRoomId', room, 'externalRateId', rate, 'checkIn', pg_temp.d(ci), 'checkOut', pg_temp.d(co),
      'rooms', rooms, 'adults', 2, 'children', 0,
      'guest', jsonb_build_object('name', guest, 'email', 'asha@example.com', 'phone', '+91 98470 11111'),
      'totalMinor', total, 'taxMinor', tax, 'currency', cur, 'paymentModel', 'ota_collect'))
    returning id)
  insert into h select k, id from e $$;
create function pg_temp.run(k text) returns text language sql as $$
  select status || '|' || outcome from public.ota_apply_reservation((select id from h where h.k = run.k)) $$;
create function pg_temp.bk(res text) returns public.bookings language sql stable as $$
  select b from public.bookings b where b.ota_connection_id = 'f9000000-0000-0000-0000-000000000001' and b.external_reservation_id = res $$;

-- ---------------------------------------------------------------- new
select pg_temp.ev('E1', 'new', 'BC-1');
select matches(pg_temp.run('E1'), '^processed\|Imported as KR-[A-Z0-9]{6}\.$', 'a new reservation is imported');
select is((select count(*) from public.bookings where external_reservation_id = 'BC-1')::int, 1, 'one booking');
select is((pg_temp.bk('BC-1')).status::text, 'confirmed', 'confirmed at once');
select is((select s.code from public.booking_sources s where s.id = (pg_temp.bk('BC-1')).source_id), 'booking_com', 'source from the channel');
select ok((pg_temp.bk('BC-1')).customer_id is null and (pg_temp.bk('BC-1')).guest_name = 'Asha Nair' and (pg_temp.bk('BC-1')).confirmed_at is not null, 'no account, guest name, confirmed_at set');
select is((pg_temp.bk('BC-1')).total_minor || ' ' || (pg_temp.bk('BC-1')).tax_minor || ' ' || (pg_temp.bk('BC-1')).subtotal_minor, '1000001 0 1000001', 'the OTA amounts are stored as sent');
select is((pg_temp.bk('BC-1')).ota_payment_model, 'ota_collect', 'payment model stored');
select is((select array_agg(price_minor order by stay_date) from public.booking_nights where booking_id = (pg_temp.bk('BC-1')).id), array[333333, 333333, 333335],
  'the total is split over the nights with the remainder on the last night');
select is((select processing_status || ' ' || attempts || ' ' || (booking_id = (pg_temp.bk('BC-1')).id) from public.ota_events where external_event_id = 'E1'),
  'processed 1 true', 'the event row records status, attempts and the booking');
select matches(pg_temp.run('E1'), '^processed\|Imported as KR-', 'the same event again reports its stored result instead of being applied twice');
select is((select count(*) from public.bookings where external_reservation_id = 'BC-1')::int, 1, 'and still one booking');
select is((select attempts from public.ota_events where external_event_id = 'E1'), 1, 'and is not counted as another attempt');
select is(private.available_rooms('a9000000-0000-0000-0000-000000000001', pg_temp.d(5)), 2, 'the import takes a room');

-- a tax split also puts the remainder on the last night
select pg_temp.ev('E1T', 'new', 'BC-T', total => 1000, tax => 4, ci => 25, co => 28);
select matches(pg_temp.run('E1T'), '^processed\|', 'a reservation with tax is imported');
select is((select array_agg(tax_minor order by stay_date) from public.booking_nights where booking_id = (pg_temp.bk('BC-T')).id), array[1, 1, 2], 'tax is split the same way');
select is((pg_temp.bk('BC-T')).subtotal_minor, 996::bigint, 'subtotal is total minus tax');

-- ---------------------------------------------------------------- sold out: still imported, flagged
select pg_temp.ev('E2', 'new', 'BC-2', room => 'R2', rate => 'P2');
select matches(pg_temp.run('E2'), '^processed\|Imported as KR-[A-Z0-9]{6}\. Overbooked: check availability\.$', 'sold-out dates still import, flagged overbooked');
select ok((pg_temp.bk('BC-2')).overbooked and (pg_temp.bk('BC-2')).status = 'confirmed', 'confirmed with overbooked = true');
select ok(not (pg_temp.bk('BC-1')).overbooked, 'an ordinary import is not flagged');

-- ---------------------------------------------------------------- modified
select pg_temp.ev('M1', 'modified', 'BC-1', occurred => '2026-12-17T11:00:00Z', ci => 10, co => 12, total => 600000);
select matches(pg_temp.run('M1'), '^processed\|Updated KR-[A-Z0-9]{6}\.$', 'a modification is applied');
select is(private.available_rooms('a9000000-0000-0000-0000-000000000001', pg_temp.d(5)), 3, 'the old nights are released');
select is(private.available_rooms('a9000000-0000-0000-0000-000000000001', pg_temp.d(10)), 2, 'the new nights are taken');
select is((pg_temp.bk('BC-1')).check_in || ' ' || (pg_temp.bk('BC-1')).check_out || ' ' || (pg_temp.bk('BC-1')).total_minor, pg_temp.d(10) || ' ' || pg_temp.d(12) || ' 600000', 'dates and amounts are replaced');
select is((select count(*) from public.booking_nights where booking_id = (pg_temp.bk('BC-1')).id)::int, 2, 'two nights now');
select pg_temp.ev('M0', 'modified', 'BC-1', occurred => '2026-12-17T10:30:00Z', ci => 20, co => 21);
select is(pg_temp.run('M0'), 'ignored|Older than the last change applied.', 'stale modification is ignored');
select is((pg_temp.bk('BC-1')).check_in, pg_temp.d(10), 'and changes nothing');

-- ---------------------------------------------------------------- cancel before new, then retry
select pg_temp.ev('C3', 'cancelled', 'BC-3', occurred => '2026-12-17T12:00:00Z');
select is(pg_temp.run('C3'), 'failed|Reservation not found yet.', 'cancel before new fails');
select pg_temp.ev('N3', 'new', 'BC-3', ci => 20, co => 22, occurred => '2026-12-17T11:00:00Z');
select matches(pg_temp.run('N3'), '^processed\|Imported', 'the new arrives');
select is(private.available_rooms('a9000000-0000-0000-0000-000000000001', pg_temp.d(20)), 2, 'it holds a room');
-- what public.ota_retry does before the service applies the event again
update public.ota_events set processing_status = 'received' where external_event_id = 'C3';
select matches(pg_temp.run('C3'), '^processed\|Cancelled KR-[A-Z0-9]{6}\.$', 'retrying the cancel now applies');
select is((pg_temp.bk('BC-3')).status::text, 'cancelled', 'booking cancelled');
select is((pg_temp.bk('BC-3')).cancel_reason, 'Cancelled on Booking.com', 'with the source as the reason');
select is(private.available_rooms('a9000000-0000-0000-0000-000000000001', pg_temp.d(20)), 3, 'a cancellation frees inventory');
select pg_temp.ev('C3B', 'cancelled', 'BC-3', occurred => '2026-12-17T13:00:00Z');
select is(pg_temp.run('C3B'), 'ignored|Already cancelled.', 'a second cancellation is ignored');
select pg_temp.ev('M3', 'modified', 'BC-3', occurred => '2026-12-17T13:00:00Z', ci => 20, co => 22);
select is(pg_temp.run('M3'), 'failed|Reservation is cancelled.', 'a cancelled reservation cannot be modified');

-- ---------------------------------------------------------------- values the schema cannot hold
select pg_temp.ev('X1', 'new', 'BC-X1', room => 'R9', rate => 'P9');
select is(pg_temp.run('X1'), 'failed|Room or rate not mapped: R9/P9.', 'an unmapped room fails readably');
select pg_temp.ev('X2', 'new', 'BC-X2', rooms => 6);
select is(pg_temp.run('X2'), 'failed|OTA reservation has 6 rooms; at most 5 are supported.', 'more than 5 rooms fails readably');
select pg_temp.ev('X3', 'new', 'BC-X3', cur => 'USD');
select is(pg_temp.run('X3'), 'failed|Currency USD is not supported.', 'a non-INR currency fails readably');
select pg_temp.ev('X4', 'new', 'BC-X4', ci => 1, co => 40);
select is(pg_temp.run('X4'), 'failed|OTA reservation has 39 nights; at most 30 are supported.', 'more than 30 nights fails readably');
select pg_temp.ev('X5', 'new', 'BC-X5', guest => '');
select is(pg_temp.run('X5'), 'failed|Guest name is missing.', 'a missing guest name fails readably');
select pg_temp.ev('X6', 'new', 'BC-X6', total => 1, co => 8);
select matches(pg_temp.run('X6'), '^processed\|', 'a total smaller than the number of nights is still imported (some nights cost 0)');
select is((select count(*) from public.bookings where external_reservation_id in ('BC-X1', 'BC-X2', 'BC-X3', 'BC-X4', 'BC-X5'))::int, 0, 'none of the failed ones left a booking behind');
select is((select processing_status from public.ota_events where external_event_id = 'X2'), 'failed', 'the event is stored as failed');

-- ---------------------------------------------------------------- access
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'c9000000-0000-0000-0000-00000000000a', 'role', 'authenticated')::text, true);
select throws_ok($$ select * from public.ota_apply_reservation((select id from h where k = 'E1')) $$, '42501', null, 'staff cannot call it (service role only)');
reset role;

-- ---------------------------------------------------------------- review fixes
-- price + tax = total on the nights (no double counting), and a reservation for nothing is still recorded
select is((select sum(price_minor + tax_minor)::bigint from public.booking_nights where booking_id = (pg_temp.bk('BC-T')).id), 1000::bigint,
  'the nights add up to the reservation total');
select pg_temp.ev('E1Z', 'new', 'BC-ZERO', total => 0, tax => 0, ci => 40, co => 42);
select matches(pg_temp.run('E1Z'), '^processed\|', 'a reservation with a total of 0 is imported');
select is((select sum(price_minor)::bigint from public.booking_nights where booking_id = (pg_temp.bk('BC-ZERO')).id), 0::bigint, 'and its nights cost 0');

select * from finish();
rollback;
