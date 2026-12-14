-- Phase 4: holds, pricing, expiry and status changes made by the booking functions.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- ---------------------------------------------------------------- setup (as postgres)
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at) values
  ('00000000-0000-0000-0000-000000000000','c5000000-0000-0000-0000-000000000001','authenticated','authenticated','fl-1@test.local','{"full_name":"Guest One"}',now(),now()),
  ('00000000-0000-0000-0000-000000000000','c5000000-0000-0000-0000-000000000002','authenticated','authenticated','fl-2@test.local','{"full_name":"Guest Two"}',now(),now()),
  ('00000000-0000-0000-0000-000000000000','c5000000-0000-0000-0000-00000000000f','authenticated','authenticated','fl-f@test.local','{"full_name":"Front"}',now(),now()),
  ('00000000-0000-0000-0000-000000000000','c5000000-0000-0000-0000-00000000000b','authenticated','authenticated','fl-m@test.local','{"full_name":"Manager"}',now(),now()),
  ('00000000-0000-0000-0000-000000000000','c5000000-0000-0000-0000-00000000000e','authenticated','authenticated','fl-e@test.local','{"full_name":"Editor"}',now(),now());
update public.profiles set role = 'front_desk' where id = 'c5000000-0000-0000-0000-00000000000f';
update public.profiles set role = 'manager'    where id = 'c5000000-0000-0000-0000-00000000000b';
update public.profiles set role = 'editor'     where id = 'c5000000-0000-0000-0000-00000000000e';

-- one physical room, ₹6,500 a night
insert into public.room_types (id, name, slug, max_adults, max_children, max_occupancy, active)
values ('a5000000-0000-0000-0000-000000000001', 'Flow T', 'pgtap-flow', 2, 1, 3, true);
insert into public.rooms (room_type_id, room_number) values ('a5000000-0000-0000-0000-000000000001', 'F1');
insert into public.rate_plans (id, room_type_id, name, cancellation_policy)
values ('e5000000-0000-0000-0000-000000000001', 'a5000000-0000-0000-0000-000000000001', 'Room only F', 'Free cancellation up to 7 days before arrival.');
insert into public.daily_rates (rate_plan_id, stay_date, price_minor)
select 'e5000000-0000-0000-0000-000000000001', private.resort_today() + g, 650000 from generate_series(0, 60) g;

create temp table h (k text primary key, id uuid, ref text, total bigint, expires timestamptz);
grant all on h to authenticated;
create function pg_temp.d(n int) returns date language sql stable security definer as $$ select private.resort_today() + n $$;
grant execute on function pg_temp.d(int) to authenticated, anon;
create function pg_temp.b(key text) returns uuid language sql stable as $$ select id from h where k = key $$;
grant execute on function pg_temp.b(text) to authenticated;
create function pg_temp.left_on(n int) returns int language sql stable as $$
  select coalesce((select rooms_left from public.search_availability(private.resort_today() + n, private.resort_today() + n + 1, 2, 0, 1)
                   where room_type_id = 'a5000000-0000-0000-0000-000000000001'), 0) $$;
create function pg_temp.as_user(uid text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true) $$;
grant execute on function pg_temp.as_user(text) to authenticated;
create function pg_temp.status(key text) returns text language sql stable as $$
  select status::text from public.bookings where id = (select id from h where k = key) $$;

-- ---------------------------------------------------------------- hold: server-side price and lock
set local role authenticated;
select pg_temp.as_user('c5000000-0000-0000-0000-000000000001');
insert into h select 'a', booking_id, reference, total_minor, expires_at
  from public.create_booking_hold('e5000000-0000-0000-0000-000000000001', pg_temp.d(10), pg_temp.d(12), 2, 0, 1);
select matches((select ref from h where k = 'a'), '^KR-[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$', 'a hold gets a KR- reference');
select is((select total from h where k = 'a'), 1365000::bigint, '2 nights at ₹6,500 + 5% GST = ₹13,650');
select is((select expires from h where k = 'a'), now() + interval '15 minutes', 'the hold lasts 15 minutes');
reset role;
select is(pg_temp.status('a'), 'hold', 'status is hold');
select is((select count(*) from public.booking_nights where booking_id = pg_temp.b('a'))::int, 2, 'one row per night');
select is((select string_agg(price_minor || '/' || tax_minor, ',' order by stay_date) from public.booking_nights where booking_id = pg_temp.b('a')),
  '650000/32500,650000/32500', 'night lines carry price and GST per room');
select is((select cancellation_policy from public.bookings where id = pg_temp.b('a')), 'Free cancellation up to 7 days before arrival.', 'policy snapshot');
select is(pg_temp.left_on(10), 0, 'the held room is no longer sold');

set local role authenticated;
select pg_temp.as_user('c5000000-0000-0000-0000-000000000002');
select throws_ok($$ select * from public.create_booking_hold('e5000000-0000-0000-0000-000000000001', pg_temp.d(11), pg_temp.d(13), 2, 0, 1) $$,
  'KR001', 'Sorry, those dates just sold out. Please choose another room or dates.', 'a second hold on a taken night is refused');
select throws_ok($$ select * from public.create_booking_hold('e5000000-0000-0000-0000-000000000001', pg_temp.d(13), pg_temp.d(13), 2, 0, 1) $$,
  '22023', 'Check-out must be after check-in.', 'bad dates use the search messages');
select throws_ok($$ select public.complete_booking(pg_temp.b('a'), 'X', 'x@test.local', '+91 98470 00000', '') $$,
  '42501', null, 'someone else cannot complete my booking');
select throws_ok($$ select public.cancel_booking(pg_temp.b('a'), '') $$, '42501', null, 'someone else cannot cancel my booking');
reset role;

-- RF#3: a later price change does not touch the booking
update public.daily_rates set price_minor = 900000 where rate_plan_id = 'e5000000-0000-0000-0000-000000000001' and stay_date = pg_temp.d(10);
select is((select total_minor from public.bookings where id = pg_temp.b('a')), 1365000::bigint, 'price change after the hold leaves the total');
select is((select price_minor from public.booking_nights where booking_id = pg_temp.b('a') and stay_date = pg_temp.d(10)), 650000, '… and the night line');

-- RF#2: an expired hold frees the room before the job runs, and cannot be completed
update public.inventory_holds set expires_at = now() - interval '1 second' where booking_id = pg_temp.b('a');
select is(pg_temp.left_on(10), 1, 'an expired hold no longer blocks the room');
set local role authenticated;
select pg_temp.as_user('c5000000-0000-0000-0000-000000000001');
select throws_ok($$ select public.complete_booking(pg_temp.b('a'), 'Ann', 'ann@test.local', '+91 98470 00000', '') $$,
  'KR002', 'This booking has expired. Please search again.', 'an expired hold cannot be completed');
reset role;
select is(private.expire_holds(), 1, 'the expiry job marks one booking');
select is(pg_temp.status('a'), 'expired', 'status is expired');
select is((select release_reason from public.inventory_holds where booking_id = pg_temp.b('a')), 'expired', 'hold released as expired');
select is(private.expire_holds(), 0, 'running it again changes nothing');

-- ---------------------------------------------------------------- open-booking limit
set local role authenticated;
select pg_temp.as_user('c5000000-0000-0000-0000-000000000001');
insert into h select 'b', booking_id, reference, total_minor, expires_at from public.create_booking_hold('e5000000-0000-0000-0000-000000000001', pg_temp.d(20), pg_temp.d(21), 2, 0, 1);
insert into h select 'c', booking_id, reference, total_minor, expires_at from public.create_booking_hold('e5000000-0000-0000-0000-000000000001', pg_temp.d(22), pg_temp.d(23), 2, 0, 1);
insert into h select 'd', booking_id, reference, total_minor, expires_at from public.create_booking_hold('e5000000-0000-0000-0000-000000000001', pg_temp.d(24), pg_temp.d(25), 2, 0, 1);
select throws_ok($$ select * from public.create_booking_hold('e5000000-0000-0000-0000-000000000001', pg_temp.d(26), pg_temp.d(27), 2, 0, 1) $$,
  'KR003', 'You already have 3 bookings waiting. Finish or cancel one first.', 'a 4th open booking is refused');

-- ---------------------------------------------------------------- complete, then the owner cancels
select lives_ok($$ select public.complete_booking(pg_temp.b('b'), 'Ann Mary', 'ann@test.local', '+91 98470 11111', 'Late arrival') $$, 'owner completes');
reset role;
select is(pg_temp.status('b'), 'pending_payment', 'completed booking waits for payment');
select is((select guest_name || '|' || guest_email || '|' || guest_phone || '|' || special_requests from public.bookings where id = pg_temp.b('b')),
  'Ann Mary|ann@test.local|+91 98470 11111|Late arrival', 'guest details stored');
select is((select full_name from public.booking_guests where booking_id = pg_temp.b('b') and is_lead), 'Ann Mary', 'lead guest row');
select is((select expires_at from public.inventory_holds where booking_id = pg_temp.b('b')), now() + interval '24 hours', 'payment window is 24 hours (until online payment, Phase 5)');
set local role authenticated;
select pg_temp.as_user('c5000000-0000-0000-0000-000000000001');
select throws_ok($$ select public.complete_booking(pg_temp.b('b'), 'Ann', 'ann@test.local', '+91 98470 11111', '') $$,
  'KR002', null, 'completing twice is refused');
select lives_ok($$ select public.cancel_booking(pg_temp.b('b'), 'Plans changed') $$, 'owner cancels a booking waiting for payment');
select throws_ok($$ select public.cancel_booking(pg_temp.b('b'), '') $$, 'KR002', 'This booking is already cancelled.', 'cancelling twice is refused');
reset role;
select is(pg_temp.status('b'), 'cancelled', 'status is cancelled');
select is((select cancel_reason from public.bookings where id = pg_temp.b('b')), 'Plans changed', 'reason stored');
select is(pg_temp.left_on(20), 1, 'the cancelled room is sellable again');

-- ---------------------------------------------------------------- staff confirm and cancel
set local role authenticated;
select pg_temp.as_user('c5000000-0000-0000-0000-000000000001');
select public.complete_booking(pg_temp.b('c'), 'Ben', 'ben@test.local', '+91 98470 22222', '');
select pg_temp.as_user('c5000000-0000-0000-0000-00000000000e');
select throws_ok($$ select public.confirm_booking(pg_temp.b('c'), '') $$, '42501', null, 'an editor cannot confirm');
select pg_temp.as_user('c5000000-0000-0000-0000-00000000000f');
select lives_ok($$ select public.confirm_booking(pg_temp.b('c'), 'Paid at the property') $$, 'front desk confirms');
select throws_ok($$ select public.confirm_booking(pg_temp.b('c'), '') $$, 'KR002', 'This booking is already confirmed.', 'confirming twice is refused');
select throws_ok($$ select public.cancel_booking(pg_temp.b('c'), 'x') $$, '42501', null, 'front desk (no bookings.cancel) cannot cancel');
select pg_temp.as_user('c5000000-0000-0000-0000-000000000001');
select throws_ok($$ select public.cancel_booking(pg_temp.b('c'), '') $$, 'KR002', 'This booking can''t be cancelled now.', 'the guest cannot cancel a confirmed booking');
reset role;
select is(pg_temp.status('c'), 'confirmed', 'status is confirmed');
select ok((select confirmed_at is not null and staff_note = 'Paid at the property' from public.bookings where id = pg_temp.b('c')), 'confirmed_at and note set');
select is((select release_reason from public.inventory_holds where booking_id = pg_temp.b('c')), 'converted', 'hold converted');
select is(pg_temp.left_on(22), 0, 'a confirmed booking keeps the room');
set local role authenticated;
select pg_temp.as_user('c5000000-0000-0000-0000-00000000000b');
select lives_ok($$ select public.cancel_booking(pg_temp.b('c'), 'Guest called') $$, 'a manager cancels a confirmed booking');
reset role;
select is(pg_temp.left_on(22), 1, 'room back after the manager cancels');

-- ---------------------------------------------------------------- function access
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select throws_ok($$ select * from public.create_booking_hold('e5000000-0000-0000-0000-000000000001', pg_temp.d(30), pg_temp.d(31), 2, 0, 1) $$,
  '42501', null, 'anon cannot hold');
reset role;
select ok(not has_function_privilege('anon', 'public.complete_booking(uuid,text,text,text,text)', 'execute'), 'anon cannot complete');
select ok(not has_function_privilege('authenticated', 'private.expire_holds()', 'execute'), 'users cannot run the expiry job');
select ok(not has_function_privilege('authenticated', 'private.place_booking(uuid,text,uuid,date,date,int,int,int,public.booking_status,int,uuid)', 'execute'),
  'users cannot call place_booking');
select is((select schedule from cron.job where jobname = 'expire-booking-holds'), '* * * * *', 'expiry job runs every minute');

select * from finish();
rollback;
