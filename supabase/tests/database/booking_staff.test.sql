-- Phase 4: walk-in/phone bookings, room assignment, check-in and check-out.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at) values
  ('00000000-0000-0000-0000-000000000000','c6000000-0000-0000-0000-00000000000f','authenticated','authenticated','st-f@test.local','{"full_name":"Front"}',now(),now()),
  ('00000000-0000-0000-0000-000000000000','c6000000-0000-0000-0000-00000000000b','authenticated','authenticated','st-m@test.local','{"full_name":"Manager"}',now(),now()),
  ('00000000-0000-0000-0000-000000000000','c6000000-0000-0000-0000-00000000000e','authenticated','authenticated','st-e@test.local','{"full_name":"Editor"}',now(),now());
update public.profiles set role = 'front_desk' where id = 'c6000000-0000-0000-0000-00000000000f';
update public.profiles set role = 'manager'    where id = 'c6000000-0000-0000-0000-00000000000b';
update public.profiles set role = 'editor'     where id = 'c6000000-0000-0000-0000-00000000000e';

-- two physical rooms S1, S2 (+ a retired S9)
insert into public.room_types (id, name, slug, max_adults, max_children, max_occupancy, active)
values ('a6000000-0000-0000-0000-000000000001', 'Staff T', 'pgtap-staff', 2, 1, 3, true);
insert into public.rooms (id, room_type_id, room_number, status) values
  ('d6000000-0000-0000-0000-000000000001', 'a6000000-0000-0000-0000-000000000001', 'S1', 'clean'),
  ('d6000000-0000-0000-0000-000000000002', 'a6000000-0000-0000-0000-000000000001', 'S2', 'clean'),
  ('d6000000-0000-0000-0000-000000000009', 'a6000000-0000-0000-0000-000000000001', 'S9', 'retired');
insert into public.rate_plans (id, room_type_id, name)
values ('e6000000-0000-0000-0000-000000000001', 'a6000000-0000-0000-0000-000000000001', 'Room only S');
insert into public.daily_rates (rate_plan_id, stay_date, price_minor)
select 'e6000000-0000-0000-0000-000000000001', private.resort_today() + g, 650000 from generate_series(0, 30) g;

create temp table h (k text primary key, id uuid);
grant all on h to authenticated;
create function pg_temp.d(n int) returns date language sql stable security definer as $$ select private.resort_today() + n $$;
grant execute on function pg_temp.d(int) to authenticated;
create function pg_temp.b(key text) returns uuid language sql stable as $$ select id from h where k = key $$;
grant execute on function pg_temp.b(text) to authenticated;
create function pg_temp.as_user(uid text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true) $$;
grant execute on function pg_temp.as_user(text) to authenticated;
create function pg_temp.walk_in(key text, ci int, co int, src text default 'walk_in') returns void language sql as $$
  insert into h select key, booking_id from public.staff_create_booking('e6000000-0000-0000-0000-000000000001', pg_temp.d(ci), pg_temp.d(co),
    2, 0, 1, src, 'Walk In ' || key, null, '+91 98470 33333', '') $$;
grant execute on function pg_temp.walk_in(text, int, int, text) to authenticated;
create function pg_temp.status(key text) returns text language sql stable as $$
  select status::text from public.bookings where id = (select id from h where k = key) $$;

-- ---------------------------------------------------------------- walk-in / phone bookings
set local role authenticated;
select pg_temp.as_user('c6000000-0000-0000-0000-00000000000e');
select throws_ok($$ select pg_temp.walk_in('x', 0, 2) $$, '42501', null, 'an editor cannot create bookings');
select pg_temp.as_user('c6000000-0000-0000-0000-00000000000f');
select throws_ok($$ select pg_temp.walk_in('x', 0, 2, 'direct') $$, '22023', 'Choose Walk-in or Phone.', 'staff bookings are walk-in or phone');
select lives_ok($$ select pg_temp.walk_in('a', 0, 2) $$, 'front desk creates a walk-in for tonight');
select lives_ok($$ select pg_temp.walk_in('b', 0, 2, 'phone') $$, 'front desk creates a phone booking');
select throws_ok($$ select pg_temp.walk_in('x', 1, 2) $$, 'KR001', null, 'no third room for a sold-out night');
select lives_ok($$ select pg_temp.walk_in('c', 2, 3) $$, 'a back-to-back stay starting the day A leaves');
reset role;
select is(pg_temp.status('a'), 'confirmed', 'staff bookings are confirmed at once');
select is((select s.code from public.bookings bk join public.booking_sources s on s.id = bk.source_id where bk.id = pg_temp.b('b')), 'phone', 'source phone stored');
select is((select created_by::text from public.bookings where id = pg_temp.b('a')), 'c6000000-0000-0000-0000-00000000000f', 'created_by is the staff member');
select ok((select confirmed_at is not null and customer_id is null and guest_name = 'Walk In a' from public.bookings where id = pg_temp.b('a')), 'confirmed, no account, guest name');
select is((select count(*) from public.inventory_holds where booking_id = pg_temp.b('a'))::int, 0, 'no hold for a confirmed booking');

-- ---------------------------------------------------------------- assign rooms
set local role authenticated;
select pg_temp.as_user('c6000000-0000-0000-0000-00000000000f');
select throws_ok($$ select public.check_in_booking(pg_temp.b('a')) $$, 'KR002', 'Assign rooms before check-in.', 'check-in needs rooms');
select throws_ok($$ select public.assign_booking_rooms(pg_temp.b('a'), array['d6000000-0000-0000-0000-000000000001','d6000000-0000-0000-0000-000000000002']::uuid[]) $$,
  '22023', 'Choose exactly 1 room.', 'room count must match');
select throws_ok($$ select public.assign_booking_rooms(pg_temp.b('a'), array['d6000000-0000-0000-0000-000000000009']::uuid[]) $$,
  '22023', 'Choose rooms of this room type that are in use.', 'retired rooms cannot be assigned');
select lives_ok($$ select public.assign_booking_rooms(pg_temp.b('a'), array['d6000000-0000-0000-0000-000000000001']::uuid[]) $$, 'assign S1 to A');
select throws_ok($$ select public.assign_booking_rooms(pg_temp.b('b'), array['d6000000-0000-0000-0000-000000000001']::uuid[]) $$,
  'KR002', 'Room S1 is already given to another booking on those dates.', 'S1 cannot go to an overlapping booking');
select lives_ok($$ select public.assign_booking_rooms(pg_temp.b('b'), array['d6000000-0000-0000-0000-000000000002']::uuid[]) $$, 'assign S2 to B');
select lives_ok($$ select public.assign_booking_rooms(pg_temp.b('c'), array['d6000000-0000-0000-0000-000000000001']::uuid[]) $$, 'back-to-back stays may share S1');
select lives_ok($$ select public.assign_booking_rooms(pg_temp.b('b'), array['d6000000-0000-0000-0000-000000000002']::uuid[]) $$, 'reassigning the same room is fine');
select pg_temp.as_user('c6000000-0000-0000-0000-00000000000e');
select throws_ok($$ select public.assign_booking_rooms(pg_temp.b('a'), array['d6000000-0000-0000-0000-000000000001']::uuid[]) $$, '42501', null, 'an editor cannot assign');
reset role;
select is((select count(*) from public.booking_rooms where booking_id = pg_temp.b('b'))::int, 1, 'reassigning replaces, not duplicates');

-- ---------------------------------------------------------------- check in / out
set local role authenticated;
select pg_temp.as_user('c6000000-0000-0000-0000-00000000000f');
select throws_ok($$ select public.check_in_booking(pg_temp.b('c')) $$, 'KR002', 'Check-in opens on the arrival date.', 'no check-in before arrival');
select lives_ok($$ select public.check_in_booking(pg_temp.b('a')) $$, 'check in A on its arrival date');
select throws_ok($$ select public.check_in_booking(pg_temp.b('a')) $$, 'KR002', 'Only confirmed bookings can be checked in.', 'checking in twice is refused');
select pg_temp.as_user('c6000000-0000-0000-0000-00000000000b');
select throws_ok($$ select public.cancel_booking(pg_temp.b('a'), 'x') $$, 'KR002', 'This booking can''t be cancelled now.', 'no cancel after check-in');
select pg_temp.as_user('c6000000-0000-0000-0000-00000000000e');
select throws_ok($$ select public.check_out_booking(pg_temp.b('a')) $$, '42501', null, 'an editor cannot check out');
select pg_temp.as_user('c6000000-0000-0000-0000-00000000000f');
select lives_ok($$ select public.check_out_booking(pg_temp.b('a')) $$, 'check out A');
select throws_ok($$ select public.check_out_booking(pg_temp.b('a')) $$, 'KR002', 'Only checked-in bookings can be checked out.', 'checking out twice is refused');
select pg_temp.as_user('c6000000-0000-0000-0000-00000000000b');
select lives_ok($$ select public.cancel_booking(pg_temp.b('b'), 'No show') $$, 'manager cancels B');
select pg_temp.as_user('c6000000-0000-0000-0000-00000000000f');
select throws_ok($$ select public.assign_booking_rooms(pg_temp.b('b'), array['d6000000-0000-0000-0000-000000000002']::uuid[]) $$,
  'KR002', 'Rooms can be assigned only to confirmed or checked-in bookings.', 'no rooms for a cancelled booking');
reset role;
select ok((select checked_in_at is not null and checked_out_at is not null from public.bookings where id = pg_temp.b('a')), 'check-in and check-out times stored');
select is(pg_temp.status('a'), 'checked_out', 'A is checked out');
select is((select status::text from public.rooms where id = 'd6000000-0000-0000-0000-000000000001'), 'dirty', 'check-out marks the room dirty');

select ok(not has_function_privilege('anon', 'public.staff_create_booking(uuid,date,date,int,int,int,text,text,text,text,text,uuid)', 'execute'), 'anon cannot create staff bookings');

select * from finish();
rollback;
