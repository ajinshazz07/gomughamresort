-- Phase 6 Task 1: OTA tables, booking columns and access rules (roles-and-permissions.md §5: ota_*).
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- ---------------------------------------------------------------- setup (as postgres)
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at) values
  ('00000000-0000-0000-0000-000000000000','c7000000-0000-0000-0000-00000000000a','authenticated','authenticated','ota-a@test.local','{"full_name":"Admin"}',now(),now()),
  ('00000000-0000-0000-0000-000000000000','c7000000-0000-0000-0000-00000000000b','authenticated','authenticated','ota-m@test.local','{"full_name":"Manager"}',now(),now()),
  ('00000000-0000-0000-0000-000000000000','c7000000-0000-0000-0000-00000000000f','authenticated','authenticated','ota-f@test.local','{"full_name":"Front"}',now(),now());
update public.profiles set role = 'admin'      where id = 'c7000000-0000-0000-0000-00000000000a';
update public.profiles set role = 'manager'    where id = 'c7000000-0000-0000-0000-00000000000b';
update public.profiles set role = 'front_desk' where id = 'c7000000-0000-0000-0000-00000000000f';

insert into public.room_types (id, name, slug, max_adults, max_children, max_occupancy, active) values
  ('a7000000-0000-0000-0000-000000000001', 'Ota T1', 'pgtap-ota-1', 2, 1, 3, true),
  ('a7000000-0000-0000-0000-000000000002', 'Ota T2', 'pgtap-ota-2', 2, 1, 3, true);
insert into public.rate_plans (id, room_type_id, name) values
  ('e7000000-0000-0000-0000-000000000001', 'a7000000-0000-0000-0000-000000000001', 'Room only 1'),
  ('e7000000-0000-0000-0000-000000000002', 'a7000000-0000-0000-0000-000000000002', 'Room only 2');

insert into public.ota_connections (id, provider, name, property_external_id, secret_reference)
values ('f7000000-0000-0000-0000-000000000001', 'fake', 'Fake CM', 'PROP-1', 'OTA_FAKE_SECRET');
insert into public.ota_mappings (id, connection_id, room_type_id, rate_plan_id, external_room_id, external_rate_id)
values ('f7000000-0000-0000-0000-0000000000a1', 'f7000000-0000-0000-0000-000000000001',
  'a7000000-0000-0000-0000-000000000001', 'e7000000-0000-0000-0000-000000000001', 'R1', 'P1');
insert into public.ota_events (id, connection_id, external_event_id, event_type, payload)
values ('f7000000-0000-0000-0000-0000000000e1', 'f7000000-0000-0000-0000-000000000001', 'EV-1', 'new', '{}');
insert into public.ota_sync_logs (id, connection_id, action, room_type_id, date_from, date_to)
values ('f7000000-0000-0000-0000-0000000000b1', 'f7000000-0000-0000-0000-000000000001', 'availability',
  'a7000000-0000-0000-0000-000000000001', private.resort_today(), private.resort_today() + 2);

create function pg_temp.as_user(uid text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true) $$;
grant execute on function pg_temp.as_user(text) to authenticated;

-- ---------------------------------------------------------------- shape
select ok((select relrowsecurity from pg_class where oid = 'public.ota_connections'::regclass), 'RLS on ota_connections');
select ok((select relrowsecurity from pg_class where oid = 'public.ota_mappings'::regclass), 'RLS on ota_mappings');
select ok((select relrowsecurity from pg_class where oid = 'public.ota_events'::regclass), 'RLS on ota_events');
select ok((select relrowsecurity from pg_class where oid = 'public.ota_sync_logs'::regclass), 'RLS on ota_sync_logs');
select ok(exists (select 1 from public.booking_sources where code = 'ota_other' and name = 'Other OTA'), 'booking source ota_other seeded');

-- ---------------------------------------------------------------- manager: ota.view
set local role authenticated;
select pg_temp.as_user('c7000000-0000-0000-0000-00000000000b');
select is((select count(*) from public.ota_connections where id = 'f7000000-0000-0000-0000-000000000001')::int, 1, 'manager sees connections (without the secret column)');
select is((select count(*) from public.ota_mappings where connection_id = 'f7000000-0000-0000-0000-000000000001')::int, 1, 'manager sees mappings');
select is((select count(*) from public.ota_events where connection_id = 'f7000000-0000-0000-0000-000000000001')::int, 1, 'manager sees events');
select is((select count(*) from public.ota_sync_logs where connection_id = 'f7000000-0000-0000-0000-000000000001')::int, 1, 'manager sees sync logs');
select throws_ok($$ select secret_reference from public.ota_connections $$, '42501', null, 'manager cannot read secret_reference');
select throws_ok($$ select * from public.ota_connections $$, '42501', null, 'select * is refused too (secret_reference included)');
select throws_ok($$ insert into public.ota_connections (provider, name, property_external_id, secret_reference)
  values ('fake', 'Nope', 'PROP-M', 'OTA_X') $$, '42501', null, 'manager cannot create a connection');
select throws_ok($$ insert into public.ota_mappings (connection_id, room_type_id, rate_plan_id, external_room_id, external_rate_id)
  values ('f7000000-0000-0000-0000-000000000001', 'a7000000-0000-0000-0000-000000000002', 'e7000000-0000-0000-0000-000000000002', 'R2', 'P2') $$,
  '42501', null, 'manager cannot create a mapping');

-- ---------------------------------------------------------------- front desk: no ota.view
select pg_temp.as_user('c7000000-0000-0000-0000-00000000000f');
select is((select count(*) from public.ota_connections where true)::int, 0, 'front desk sees no connections');
select is((select count(*) from public.ota_mappings)::int, 0, 'front desk sees no mappings');
select is((select count(*) from public.ota_events)::int, 0, 'front desk sees no events');
select is((select count(*) from public.ota_sync_logs)::int, 0, 'front desk sees no sync logs');

-- ---------------------------------------------------------------- admin: ota.manage
select pg_temp.as_user('c7000000-0000-0000-0000-00000000000a');
select lives_ok($$ insert into public.ota_connections (id, provider, name, property_external_id, secret_reference)
  values ('f7000000-0000-0000-0000-000000000002', 'fake', 'Second', 'PROP-2', 'OTA_FAKE_SECRET_2') $$, 'admin creates a connection');
select lives_ok($$ update public.ota_connections set name = 'Second renamed' where id = 'f7000000-0000-0000-0000-000000000002' $$, 'admin updates a connection');
select lives_ok($$ insert into public.ota_mappings (id, connection_id, room_type_id, rate_plan_id, external_room_id, external_rate_id)
  values ('f7000000-0000-0000-0000-0000000000a2', 'f7000000-0000-0000-0000-000000000001', 'a7000000-0000-0000-0000-000000000002', 'e7000000-0000-0000-0000-000000000002', 'R2', 'P2') $$, 'admin creates a mapping');
select lives_ok($$ delete from public.ota_mappings where id = 'f7000000-0000-0000-0000-0000000000a2' $$, 'admin deletes a mapping');
select throws_ok($$ insert into public.ota_mappings (connection_id, room_type_id, rate_plan_id, external_room_id, external_rate_id)
  values ('f7000000-0000-0000-0000-000000000001', 'a7000000-0000-0000-0000-000000000001', 'e7000000-0000-0000-0000-000000000002', 'R3', 'P3') $$,
  'P0001', 'Rate plan does not belong to this room type.', 'a rate plan of another room type is refused');
select throws_ok($$ insert into public.ota_connections (provider, name, property_external_id, secret_reference)
  values ('fake', 'Bad secret', 'PROP-3', 'PATH') $$, '23514', null, 'a secret reference must look like OTA_EXAMPLE');

-- nobody but the service role writes events and sync logs
select throws_ok($$ insert into public.ota_events (connection_id, external_event_id, event_type, payload)
  values ('f7000000-0000-0000-0000-000000000001', 'EV-X', 'new', '{}') $$, '42501', null, 'authenticated cannot insert ota_events');
select throws_ok($$ insert into public.ota_sync_logs (connection_id, action, room_type_id, date_from, date_to)
  values ('f7000000-0000-0000-0000-000000000001', 'availability', 'a7000000-0000-0000-0000-000000000001', current_date, current_date) $$,
  '42501', null, 'authenticated cannot insert ota_sync_logs');
select throws_ok($$ update public.ota_events set outcome = 'x' $$, '42501', null, 'authenticated cannot update ota_events');
reset role;

-- ---------------------------------------------------------------- constraints (as postgres)
select throws_ok($$ insert into public.ota_events (connection_id, external_event_id, event_type, payload)
  values ('f7000000-0000-0000-0000-000000000001', 'EV-1', 'new', '{}') $$, '23505', null, 'a second (connection, external event) is refused');
select throws_ok($$ insert into public.ota_connections (provider, name, property_external_id, secret_reference)
  values ('fake', 'Dup', 'PROP-1', 'OTA_FAKE_SECRET') $$, '23505', null, 'a second (provider, property) is refused');
select throws_ok($$ insert into public.ota_mappings (connection_id, room_type_id, rate_plan_id, external_room_id, external_rate_id)
  values ('f7000000-0000-0000-0000-000000000001', 'a7000000-0000-0000-0000-000000000001', 'e7000000-0000-0000-0000-000000000001', 'R9', 'P9') $$,
  '23505', null, 'one mapping per rate plan per connection');
select throws_ok($$ insert into public.ota_events (connection_id, external_event_id, event_type, payload, processing_status)
  values ('f7000000-0000-0000-0000-000000000001', 'EV-2', 'new', '{}', 'bogus') $$, '23514', null, 'processing_status is checked');

-- a booking with an OTA connection but no external reservation id fails the all-or-none check
select throws_ok($$ insert into public.bookings (reference, source_id, status, room_type_id, rate_plan_id, room_type_name, rate_plan_name, meal_plan,
    check_in, check_out, adults, children, rooms_count, subtotal_minor, tax_minor, total_minor, ota_connection_id)
  values ('KR-OTA001', (select id from public.booking_sources where code = 'booking_com'), 'confirmed',
    'a7000000-0000-0000-0000-000000000001', 'e7000000-0000-0000-0000-000000000001', 'Ota T1', 'Room only 1', 'room_only',
    private.resort_today() + 5, private.resort_today() + 6, 2, 0, 1, 1000, 0, 1000, 'f7000000-0000-0000-0000-000000000001') $$,
  '23514', null, 'OTA columns on a booking are all null or all set');
select lives_ok($$ insert into public.bookings (reference, source_id, status, room_type_id, rate_plan_id, room_type_name, rate_plan_name, meal_plan,
    check_in, check_out, adults, children, rooms_count, subtotal_minor, tax_minor, total_minor,
    ota_connection_id, external_reservation_id, ota_payment_model)
  values ('KR-OTA002', (select id from public.booking_sources where code = 'booking_com'), 'confirmed',
    'a7000000-0000-0000-0000-000000000001', 'e7000000-0000-0000-0000-000000000001', 'Ota T1', 'Room only 1', 'room_only',
    private.resort_today() + 5, private.resort_today() + 6, 2, 0, 1, 1000, 0, 1000,
    'f7000000-0000-0000-0000-000000000001', 'BC-1', 'ota_collect') $$, 'a booking with all three OTA columns is accepted');
select throws_ok($$ insert into public.bookings (reference, source_id, status, room_type_id, rate_plan_id, room_type_name, rate_plan_name, meal_plan,
    check_in, check_out, adults, children, rooms_count, subtotal_minor, tax_minor, total_minor,
    ota_connection_id, external_reservation_id, ota_payment_model)
  values ('KR-OTA003', (select id from public.booking_sources where code = 'booking_com'), 'confirmed',
    'a7000000-0000-0000-0000-000000000001', 'e7000000-0000-0000-0000-000000000001', 'Ota T1', 'Room only 1', 'room_only',
    private.resort_today() + 5, private.resort_today() + 6, 2, 0, 1, 1000, 0, 1000,
    'f7000000-0000-0000-0000-000000000001', 'BC-1', 'ota_collect') $$,
  '23505', null, 'the same (connection, external reservation) cannot be stored twice');

select * from finish();
rollback;
