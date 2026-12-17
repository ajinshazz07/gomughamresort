-- Phase 6 Task 2: outbound sync queue (triggers, claim, finish, payload, full sync).
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- ---------------------------------------------------------------- setup (as postgres)
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at) values
  ('00000000-0000-0000-0000-000000000000','c8000000-0000-0000-0000-00000000000a','authenticated','authenticated','sq-a@test.local','{"full_name":"Admin"}',now(),now()),
  ('00000000-0000-0000-0000-000000000000','c8000000-0000-0000-0000-00000000000f','authenticated','authenticated','sq-f@test.local','{"full_name":"Front"}',now(),now()),
  ('00000000-0000-0000-0000-000000000000','c8000000-0000-0000-0000-000000000001','authenticated','authenticated','sq-1@test.local','{"full_name":"Guest"}',now(),now());
update public.profiles set role = 'admin'      where id = 'c8000000-0000-0000-0000-00000000000a';
update public.profiles set role = 'front_desk' where id = 'c8000000-0000-0000-0000-00000000000f';

-- three room types (T1 and T3 mapped, T2 not), two rooms each, one plan each, rates for 400 days
insert into public.room_types (id, name, slug, max_adults, max_children, max_occupancy, active) values
  ('a8000000-0000-0000-0000-000000000001', 'Sq T1', 'pgtap-sq-1', 2, 1, 3, true),
  ('a8000000-0000-0000-0000-000000000002', 'Sq T2', 'pgtap-sq-2', 2, 1, 3, true),
  ('a8000000-0000-0000-0000-000000000003', 'Sq T3', 'pgtap-sq-3', 2, 1, 3, true);
insert into public.rooms (room_type_id, room_number, status)
select t.id, t.n || g, 'clean'
from (values ('a8000000-0000-0000-0000-000000000001'::uuid, 'Q1-'), ('a8000000-0000-0000-0000-000000000002'::uuid, 'Q2-'),
             ('a8000000-0000-0000-0000-000000000003'::uuid, 'Q3-')) t(id, n), generate_series(1, 2) g;
insert into public.rate_plans (id, room_type_id, name) values
  ('e8000000-0000-0000-0000-000000000001', 'a8000000-0000-0000-0000-000000000001', 'Plan 1'),
  ('e8000000-0000-0000-0000-000000000002', 'a8000000-0000-0000-0000-000000000002', 'Plan 2'),
  ('e8000000-0000-0000-0000-000000000003', 'a8000000-0000-0000-0000-000000000003', 'Plan 3');
insert into public.daily_rates (rate_plan_id, stay_date, price_minor)
select p.id, private.resort_today() + g, 650000
from public.rate_plans p, generate_series(0, 400) g
where p.id in ('e8000000-0000-0000-0000-000000000001', 'e8000000-0000-0000-0000-000000000002', 'e8000000-0000-0000-0000-000000000003');

-- connections are created AFTER the rates, so the setup above queued nothing
insert into public.ota_connections (id, provider, name, property_external_id, status, secret_reference) values
  ('f8000000-0000-0000-0000-000000000001', 'fake', 'Active CM', 'PROP-A', 'active', 'OTA_FAKE_SECRET'),
  ('f8000000-0000-0000-0000-000000000002', 'fake', 'Paused CM', 'PROP-P', 'paused', 'OTA_FAKE_SECRET');
insert into public.ota_mappings (connection_id, room_type_id, rate_plan_id, external_room_id, external_rate_id) values
  ('f8000000-0000-0000-0000-000000000001', 'a8000000-0000-0000-0000-000000000001', 'e8000000-0000-0000-0000-000000000001', 'R1', 'P1'),
  ('f8000000-0000-0000-0000-000000000001', 'a8000000-0000-0000-0000-000000000003', 'e8000000-0000-0000-0000-000000000003', 'R3', 'P3'),
  ('f8000000-0000-0000-0000-000000000002', 'a8000000-0000-0000-0000-000000000001', 'e8000000-0000-0000-0000-000000000001', 'R1', 'P1');

create temp table h (k text primary key, id uuid);
grant all on h to authenticated;
create function pg_temp.d(n int) returns date language sql stable security definer as $$ select private.resort_today() + n $$;
grant execute on function pg_temp.d(int) to authenticated;
create function pg_temp.as_user(uid text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true) $$;
grant execute on function pg_temp.as_user(text) to authenticated;
create function pg_temp.hold(key text, plan text, ci int, co int) returns void language sql as $$
  insert into h select key, booking_id from public.create_booking_hold(plan::uuid, pg_temp.d(ci), pg_temp.d(co), 2, 0, 1) $$;
grant execute on function pg_temp.hold(text, text, int, int) to authenticated;
create function pg_temp.fail_cycle(p_id uuid) returns text[] language plpgsql as $$
declare r public.ota_sync_logs; out text[] := '{}'; i int;
begin
  for i in 1..9 loop
    perform 1 from public.ota_claim_sync_batch(10);
    perform public.ota_finish_sync(p_id, false, true, 'down');
    select * into r from public.ota_sync_logs where id = p_id;
    out := out || (r.status || ' ' || r.retry_count || ' ' || (r.next_attempt_at - now())::text);
    update public.ota_sync_logs set next_attempt_at = now() where id = p_id;
  end loop;
  return out;
end $$;

select is((select count(*) from public.ota_sync_logs where connection_id in ('f8000000-0000-0000-0000-000000000001', 'f8000000-0000-0000-0000-000000000002'))::int, 0, 'setup (rates, rooms, mappings) queued nothing');

-- ---------------------------------------------------------------- website holds queue availability
set local role authenticated;
select pg_temp.as_user('c8000000-0000-0000-0000-000000000001');
select lives_ok($$ select pg_temp.hold('h1', 'e8000000-0000-0000-0000-000000000001', 5, 8) $$, 'guest holds a mapped room type for 3 nights');
reset role;
select is((select count(*) from public.ota_sync_logs where connection_id = 'f8000000-0000-0000-0000-000000000001' and action = 'availability' and status = 'pending')::int, 1,
  'a hold on a mapped room type creates one pending availability row');
select is((select date_from from public.ota_sync_logs where connection_id = 'f8000000-0000-0000-0000-000000000001' and action = 'availability'), pg_temp.d(5), 'it starts on the first night');
select is((select date_to from public.ota_sync_logs where connection_id = 'f8000000-0000-0000-0000-000000000001' and action = 'availability'), pg_temp.d(7), 'it ends on the last night (check-out day not included)');
select is((select count(*) from public.ota_sync_logs where connection_id = 'f8000000-0000-0000-0000-000000000002')::int, 0, 'a paused connection creates no row');

set local role authenticated;
select pg_temp.as_user('c8000000-0000-0000-0000-000000000001');
select lives_ok($$ select pg_temp.hold('h2', 'e8000000-0000-0000-0000-000000000002', 5, 8) $$, 'guest holds an unmapped room type');
reset role;
select is((select count(*) from public.ota_sync_logs where connection_id in ('f8000000-0000-0000-0000-000000000001', 'f8000000-0000-0000-0000-000000000002'))::int, 1, 'an unmapped room type creates no row');

-- ---------------------------------------------------------------- rates
delete from public.ota_sync_logs;
update public.daily_rates set price_minor = price_minor + 100 where rate_plan_id = 'e8000000-0000-0000-0000-000000000001';
select is((select count(*) from public.ota_sync_logs where action = 'rates' and status = 'pending')::int, 1, 'bulk rate edit coalesces into one pending row');
select is((select date_from from public.ota_sync_logs where action = 'rates'), private.resort_today(), 'the bulk row starts today');
select is((select date_to from public.ota_sync_logs where action = 'rates'), private.resort_today() + 365, 'and ends at the 365-day horizon');
select is((select rate_plan_id::text from public.ota_sync_logs where action = 'rates'), 'e8000000-0000-0000-0000-000000000001', 'for that rate plan');

delete from public.ota_sync_logs;
update public.daily_rates set price_minor = price_minor + 1 where rate_plan_id = 'e8000000-0000-0000-0000-000000000001' and stay_date between pg_temp.d(10) and pg_temp.d(12);
update public.daily_rates set price_minor = price_minor + 1 where rate_plan_id = 'e8000000-0000-0000-0000-000000000001' and stay_date between pg_temp.d(20) and pg_temp.d(25);
select is((select count(*) from public.ota_sync_logs where action = 'rates' and status = 'pending')::int, 1, 'two separate edits merge into one row');
select is((select date_from || ' ' || date_to from public.ota_sync_logs where action = 'rates'), pg_temp.d(10) || ' ' || pg_temp.d(25), 'spanning both ranges');
select is((select count(*) from public.ota_sync_logs where action = 'rates' and rate_plan_id = 'e8000000-0000-0000-0000-000000000002')::int, 0, 'an unmapped plan queues nothing');

-- ---------------------------------------------------------------- expiring a hold
set local role authenticated;
select pg_temp.as_user('c8000000-0000-0000-0000-000000000001');
select lives_ok($$ select pg_temp.hold('h3', 'e8000000-0000-0000-0000-000000000001', 30, 31) $$, 'guest holds one more night');
reset role;
delete from public.ota_sync_logs;
update public.inventory_holds set expires_at = now() - interval '1 minute' where booking_id = (select id from h where k = 'h3');
select private.expire_holds();
select is((select date_from from public.ota_sync_logs where action = 'availability' and status = 'pending' and room_type_id = 'a8000000-0000-0000-0000-000000000001'),
  pg_temp.d(30), 'expire_holds() releasing a hold queues availability for its night');

-- ---------------------------------------------------------------- claim
delete from public.ota_sync_logs;
insert into public.ota_sync_logs (connection_id, action, room_type_id, rate_plan_id, date_from, date_to) values
  ('f8000000-0000-0000-0000-000000000001', 'availability', 'a8000000-0000-0000-0000-000000000001', null, pg_temp.d(1), pg_temp.d(2)),
  ('f8000000-0000-0000-0000-000000000001', 'availability', 'a8000000-0000-0000-0000-000000000003', null, pg_temp.d(1), pg_temp.d(2)),
  ('f8000000-0000-0000-0000-000000000001', 'rates', 'a8000000-0000-0000-0000-000000000001', 'e8000000-0000-0000-0000-000000000001', pg_temp.d(1), pg_temp.d(2)),
  ('f8000000-0000-0000-0000-000000000001', 'rates', 'a8000000-0000-0000-0000-000000000003', 'e8000000-0000-0000-0000-000000000003', pg_temp.d(1), pg_temp.d(2));
set local role authenticated;
select pg_temp.as_user('c8000000-0000-0000-0000-00000000000a');
select throws_ok($$ select * from public.ota_claim_sync_batch(3) $$, '42501', null, 'staff cannot claim sync rows (service role only)');
reset role;
select is((select count(*) from public.ota_claim_sync_batch(3))::int, 3, 'claim returns at most the limit');
select is((select count(*) from public.ota_sync_logs where status = 'sending')::int, 3, 'and marks those rows sending');
select is((select count(*) from public.ota_claim_sync_batch(10))::int, 1, 'a second claim does not return rows already claimed');

-- ---------------------------------------------------------------- finish and backoff
delete from public.ota_sync_logs;
insert into public.ota_sync_logs (id, connection_id, action, room_type_id, date_from, date_to)
values ('f8000000-0000-0000-0000-0000000000c1', 'f8000000-0000-0000-0000-000000000001', 'availability', 'a8000000-0000-0000-0000-000000000001', pg_temp.d(1), pg_temp.d(1));
select is(pg_temp.fail_cycle('f8000000-0000-0000-0000-0000000000c1'),
  array['pending 1 00:01:00', 'pending 2 00:02:00', 'pending 3 00:04:00', 'pending 4 00:08:00', 'pending 5 00:16:00',
        'pending 6 00:32:00', 'pending 7 01:00:00', 'pending 8 01:00:00', 'failed 8 00:00:00'],
  'retryable failures back off 1, 2, 4 ... capped at 60 minutes; the 9th failure stops at failed');

delete from public.ota_sync_logs;
insert into public.ota_sync_logs (id, connection_id, action, room_type_id, date_from, date_to) values
  ('f8000000-0000-0000-0000-0000000000c2', 'f8000000-0000-0000-0000-000000000001', 'availability', 'a8000000-0000-0000-0000-000000000001', pg_temp.d(1), pg_temp.d(1)),
  ('f8000000-0000-0000-0000-0000000000c3', 'f8000000-0000-0000-0000-000000000001', 'availability', 'a8000000-0000-0000-0000-000000000003', pg_temp.d(1), pg_temp.d(1));
select count(*) from public.ota_claim_sync_batch(10);
select public.ota_finish_sync('f8000000-0000-0000-0000-0000000000c2', true, false, 'fake: 1 days');
select public.ota_finish_sync('f8000000-0000-0000-0000-0000000000c3', false, false, 'fake: rejected');
select is((select status || ' ' || response_summary from public.ota_sync_logs where id = 'f8000000-0000-0000-0000-0000000000c2'), 'sent fake: 1 days', 'ok finishes as sent with the response');
select ok((select last_sync_at is not null from public.ota_connections where id = 'f8000000-0000-0000-0000-000000000001'), 'and stamps last_sync_at on the connection');
select is((select status || ' ' || retry_count from public.ota_sync_logs where id = 'f8000000-0000-0000-0000-0000000000c3'), 'failed 0', 'a non-retryable failure fails at once');

-- ---------------------------------------------------------------- payload
delete from public.ota_sync_logs;
insert into public.daily_inventory (room_type_id, stay_date, total_rooms) values ('a8000000-0000-0000-0000-000000000001', pg_temp.d(40), 1);
with b as (
  insert into public.bookings (reference, source_id, status, room_type_id, rate_plan_id, room_type_name, rate_plan_name, meal_plan,
    check_in, check_out, adults, children, rooms_count, subtotal_minor, tax_minor, total_minor)
  values ('KR-SQ0001', (select id from public.booking_sources where code = 'direct'), 'confirmed',
    'a8000000-0000-0000-0000-000000000001', 'e8000000-0000-0000-0000-000000000001', 'Sq T1', 'Plan 1', 'room_only',
    pg_temp.d(40), pg_temp.d(41), 2, 0, 2, 2000, 0, 2000) returning id)
insert into public.booking_nights (booking_id, stay_date, room_type_id, rooms, price_minor, tax_minor)
select id, pg_temp.d(40), 'a8000000-0000-0000-0000-000000000001', 2, 1000, 0 from b;
select is((select count(*) from public.ota_sync_logs where action = 'availability' and status = 'pending')::int, 1, 'inserting nights queued availability');
select is((select public.ota_sync_payload(id)->'days'->0->>'available' from public.ota_sync_logs where action = 'availability' and status = 'pending'), '0',
  'an overbooked night is sent as available = 0, never negative');
select is((select public.ota_sync_payload(id)->>'action' || ' ' || (public.ota_sync_payload(id)->>'propertyExternalId') || ' ' || jsonb_array_length(public.ota_sync_payload(id)->'mappings')
  from public.ota_sync_logs where action = 'availability' and status = 'pending'), 'availability PROP-A 1', 'payload carries action, property and mappings');
select is((select public.ota_sync_payload(id)->'days'->0->>'date' from public.ota_sync_logs where action = 'availability' and status = 'pending'), pg_temp.d(40)::text, 'and the date');

delete from public.ota_sync_logs;
update public.daily_rates set closed_to_arrival = true, min_stay = 2
  where rate_plan_id = 'e8000000-0000-0000-0000-000000000001' and stay_date between pg_temp.d(10) and pg_temp.d(11);
select is((select jsonb_array_length(public.ota_sync_payload(id)->'days') from public.ota_sync_logs where action = 'rates' and status = 'pending'), 2, 'a rates payload has one day per edited date');
select is((select (public.ota_sync_payload(id)->'days'->0)::text from public.ota_sync_logs where action = 'rates' and status = 'pending'),
  jsonb_build_object('date', pg_temp.d(10), 'priceMinor', (select price_minor from public.daily_rates where rate_plan_id = 'e8000000-0000-0000-0000-000000000001' and stay_date = pg_temp.d(10)), 'minStay', 2, 'closedToArrival', true, 'stopSell', false)::text, 'with price, min stay and restrictions');

-- ---------------------------------------------------------------- full sync
delete from public.ota_sync_logs;
set local role authenticated;
select pg_temp.as_user('c8000000-0000-0000-0000-00000000000f');
select throws_ok($$ select public.ota_request_full_sync('f8000000-0000-0000-0000-000000000001') $$, '42501', null, 'front desk cannot request a full sync');
select pg_temp.as_user('c8000000-0000-0000-0000-00000000000a');
select is((select public.ota_request_full_sync('f8000000-0000-0000-0000-000000000001')), 4, 'admin queues availability and rates for both mappings');
select is((select public.ota_request_full_sync('f8000000-0000-0000-0000-000000000001')), 4, 'asking twice still leaves 4 pending rows (merged)');
reset role;
select is((select min(date_from) || ' ' || max(date_to) from public.ota_sync_logs where status = 'pending'),
  private.resort_today() || ' ' || (private.resort_today() + 365), 'covering the full 365-day horizon');

-- ---------------------------------------------------------------- review fixes
-- a retryable failure while a newer pending row exists folds into it (no unique violation, nothing stuck)
delete from public.ota_sync_logs;
insert into public.ota_sync_logs (id, connection_id, action, room_type_id, date_from, date_to)
values ('d8000000-0000-0000-0000-000000000001', 'f8000000-0000-0000-0000-000000000001', 'availability', 'a8000000-0000-0000-0000-000000000001', pg_temp.d(1), pg_temp.d(3));
select is((select count(*) from public.ota_claim_sync_batch(10))::int, 1, 'the row is claimed');
insert into public.ota_sync_logs (id, connection_id, action, room_type_id, date_from, date_to)
values ('d8000000-0000-0000-0000-000000000002', 'f8000000-0000-0000-0000-000000000001', 'availability', 'a8000000-0000-0000-0000-000000000001', pg_temp.d(10), pg_temp.d(12));
select lives_ok($$ select public.ota_finish_sync('d8000000-0000-0000-0000-000000000001', false, true, 'down') $$, 'retrying while a newer pending row exists does not clash');
select is((select count(*) from public.ota_sync_logs)::int, 1, 'one row is left');
select is((select date_from || ' ' || date_to || ' ' || retry_count || ' ' || status from public.ota_sync_logs),
  pg_temp.d(1) || ' ' || pg_temp.d(12) || ' 1 pending', 'it covers both ranges and keeps the retry count');

-- a key with a live 'sending' row waits; a stale one is taken again; a paused connection sends nothing
delete from public.ota_sync_logs;
insert into public.ota_sync_logs (id, connection_id, action, room_type_id, date_from, date_to, status)
values ('d8000000-0000-0000-0000-000000000003', 'f8000000-0000-0000-0000-000000000001', 'availability', 'a8000000-0000-0000-0000-000000000001', pg_temp.d(1), pg_temp.d(2), 'sending');
insert into public.ota_sync_logs (id, connection_id, action, room_type_id, date_from, date_to)
values ('d8000000-0000-0000-0000-000000000004', 'f8000000-0000-0000-0000-000000000001', 'availability', 'a8000000-0000-0000-0000-000000000001', pg_temp.d(5), pg_temp.d(6));
select is((select count(*) from public.ota_claim_sync_batch(10))::int, 0, 'a newer row waits while an older push for the same key is in flight');
alter table public.ota_sync_logs disable trigger set_updated_at;
update public.ota_sync_logs set updated_at = now() - interval '11 minutes' where id = 'd8000000-0000-0000-0000-000000000003';
select is((select count(*) from public.ota_claim_sync_batch(10))::int, 2, 'a push stuck for over 10 minutes is taken again, and the key is free');
alter table public.ota_sync_logs enable trigger set_updated_at;
delete from public.ota_sync_logs;
insert into public.ota_sync_logs (connection_id, action, room_type_id, date_from, date_to)
values ('f8000000-0000-0000-0000-000000000002', 'availability', 'a8000000-0000-0000-0000-000000000001', pg_temp.d(1), pg_temp.d(2));
select is((select count(*) from public.ota_claim_sync_batch(10))::int, 0, 'a paused connection sends nothing');

-- deleting rates or inventory is pushed, and the rates payload closes days that have no rate
delete from public.ota_sync_logs;
delete from public.daily_rates where rate_plan_id = 'e8000000-0000-0000-0000-000000000001' and stay_date between pg_temp.d(5) and pg_temp.d(7);
select is((select date_from || ' ' || date_to from public.ota_sync_logs where action = 'rates' and connection_id = 'f8000000-0000-0000-0000-000000000001'),
  pg_temp.d(5) || ' ' || pg_temp.d(7), 'clearing rates queues a rates push for those days');
update public.ota_sync_logs set date_from = pg_temp.d(4), date_to = pg_temp.d(8) where action = 'rates';
select is((select count(*) from jsonb_array_elements(public.ota_sync_payload((select id from public.ota_sync_logs where action = 'rates'))->'days') x
           where (x->>'stopSell')::boolean and x->>'priceMinor' = '0')::int, 3, 'the three cleared days are sent closed');
select is((select count(*) from jsonb_array_elements(public.ota_sync_payload((select id from public.ota_sync_logs where action = 'rates'))->'days') x
           where not (x->>'stopSell')::boolean)::int, 2, 'and the two days around them stay open');
delete from public.ota_sync_logs;
insert into public.daily_inventory (room_type_id, stay_date, total_rooms) select 'a8000000-0000-0000-0000-000000000001', pg_temp.d(20), 2;
delete from public.ota_sync_logs;
delete from public.daily_inventory where room_type_id = 'a8000000-0000-0000-0000-000000000001' and stay_date = pg_temp.d(20);
select is((select count(*) from public.ota_sync_logs where action = 'availability' and room_type_id = 'a8000000-0000-0000-0000-000000000001')::int, 1, 'resetting an inventory override queues availability');

-- a change to a physical room re-sends the whole horizon
delete from public.ota_sync_logs;
update public.rooms set room_number = room_number where room_type_id = 'a8000000-0000-0000-0000-000000000001';
select is((select date_from || ' ' || date_to from public.ota_sync_logs where action = 'availability' and room_type_id = 'a8000000-0000-0000-0000-000000000001'),
  pg_temp.d(0) || ' ' || pg_temp.d(365), 'a room change queues availability for the whole horizon');

select * from finish();

rollback;
