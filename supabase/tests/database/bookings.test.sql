-- Phase 4: booking tables, access rules and live availability.
-- Follows docs/architecture/roles-and-permissions.md §5 (Phase 4 rows) and §9.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- ---------------------------------------------------------------- setup (as postgres)
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at) values
  ('00000000-0000-0000-0000-000000000000','c4000000-0000-0000-0000-00000000000e','authenticated','authenticated','bk-e@test.local','{"full_name":"Editor"}',now(),now()),
  ('00000000-0000-0000-0000-000000000000','c4000000-0000-0000-0000-00000000000f','authenticated','authenticated','bk-f@test.local','{"full_name":"Front"}',now(),now()),
  ('00000000-0000-0000-0000-000000000000','c4000000-0000-0000-0000-000000000001','authenticated','authenticated','bk-1@test.local','{"full_name":"Guest One"}',now(),now()),
  ('00000000-0000-0000-0000-000000000000','c4000000-0000-0000-0000-000000000002','authenticated','authenticated','bk-2@test.local','{"full_name":"Guest Two"}',now(),now());
update public.profiles set role = 'editor'     where id = 'c4000000-0000-0000-0000-00000000000e';
update public.profiles set role = 'front_desk' where id = 'c4000000-0000-0000-0000-00000000000f';

insert into public.room_types (id, name, slug, max_adults, max_children, max_occupancy, active)
values ('a4000000-0000-0000-0000-000000000001', 'Book T', 'pgtap-book', 2, 1, 3, true);
insert into public.rooms (room_type_id, room_number)
select 'a4000000-0000-0000-0000-000000000001', 'B' || g from generate_series(1, 5) g;
insert into public.rate_plans (id, room_type_id, name)
values ('e4000000-0000-0000-0000-000000000001', 'a4000000-0000-0000-0000-000000000001', 'Room only B');
insert into public.daily_rates (rate_plan_id, stay_date, price_minor)
select 'e4000000-0000-0000-0000-000000000001', private.resort_today() + g, 650000 from generate_series(0, 40) g;

-- one booking per status, each for 1 room on night +20 (room type has 5 rooms), owned by guest one unless noted
create function pg_temp.bk(p_id text, p_status public.booking_status, p_rooms int default 1, p_owner uuid default 'c4000000-0000-0000-0000-000000000001',
                           p_hold interval default null, p_released boolean default false) returns uuid language plpgsql as $$
declare b uuid := ('b4000000-0000-0000-0000-' || lpad(p_id, 12, '0'))::uuid;
begin
  insert into public.bookings (id, reference, customer_id, source_id, status, room_type_id, rate_plan_id, room_type_name, rate_plan_name, meal_plan,
    check_in, check_out, adults, children, rooms_count, subtotal_minor, tax_minor, total_minor)
  values (b, 'KR-T' || lpad(p_id, 5, '0'), p_owner, (select id from public.booking_sources where code = 'direct'), p_status,
    'a4000000-0000-0000-0000-000000000001', 'e4000000-0000-0000-0000-000000000001', 'Book T', 'Room only B', 'room_only',
    private.resort_today() + 20, private.resort_today() + 21, 2, 0, p_rooms, 650000 * p_rooms, 32500 * p_rooms, 682500 * p_rooms);
  insert into public.booking_nights (booking_id, stay_date, room_type_id, rooms, price_minor, tax_minor)
  values (b, private.resort_today() + 20, 'a4000000-0000-0000-0000-000000000001', p_rooms, 650000, 32500);
  insert into public.booking_guests (booking_id, full_name, is_lead) values (b, 'Lead ' || p_id, true);
  if p_hold is not null then
    insert into public.inventory_holds (booking_id, expires_at, released_at, release_reason)
    values (b, now() + p_hold, case when p_released then now() end, case when p_released then 'cancelled' end);
  end if;
  return b;
end $$;
create function pg_temp.booked() returns int language sql as $$ select private.booked_rooms('a4000000-0000-0000-0000-000000000001', private.resort_today() + 20) $$;
grant execute on function pg_temp.bk(text, public.booking_status, int, uuid, interval, boolean) to authenticated;

-- ---------------------------------------------------------------- structure
select has_type('public', 'booking_status', 'booking_status type exists');
select is(enum_range(null::public.booking_status)::text[],
  array['hold','pending_payment','confirmed','cancelled','failed','expired','checked_in','checked_out'], 'the 8 statuses, in order');
select ok((select relrowsecurity from pg_class where oid = 'public.bookings'::regclass), 'RLS on bookings');
select ok((select relrowsecurity from pg_class where oid = 'public.booking_nights'::regclass), 'RLS on booking_nights');
select ok((select relrowsecurity from pg_class where oid = 'public.booking_guests'::regclass), 'RLS on booking_guests');
select ok((select relrowsecurity from pg_class where oid = 'public.booking_rooms'::regclass), 'RLS on booking_rooms');
select ok((select relrowsecurity from pg_class where oid = 'public.inventory_holds'::regclass), 'RLS on inventory_holds');
select throws_ok($$
  insert into public.bookings (reference, status, room_type_id, rate_plan_id, room_type_name, rate_plan_name, meal_plan,
    check_in, check_out, adults, children, rooms_count, subtotal_minor, tax_minor, total_minor, source_id)
  values ('KR-BAD001', 'hold', 'a4000000-0000-0000-0000-000000000001', 'e4000000-0000-0000-0000-000000000001', 'x', 'y', 'room_only',
    current_date + 5, current_date + 6, 2, 0, 1, 100, 5, 106, (select id from public.booking_sources where code = 'direct')) $$,
  '23514', null, 'total must equal subtotal + tax');
select throws_ok($$
  insert into public.bookings (reference, status, room_type_id, rate_plan_id, room_type_name, rate_plan_name, meal_plan,
    check_in, check_out, adults, children, rooms_count, subtotal_minor, tax_minor, total_minor, source_id)
  values ('KR-BAD002', 'hold', 'a4000000-0000-0000-0000-000000000001', 'e4000000-0000-0000-0000-000000000001', 'x', 'y', 'room_only',
    current_date + 5, current_date + 5, 2, 0, 1, 100, 5, 105, (select id from public.booking_sources where code = 'direct')) $$,
  '23514', null, 'check-out must be after check-in');

-- ---------------------------------------------------------------- booked_rooms counts only live bookings
select is(pg_temp.booked(), 0, 'nothing booked yet');
select pg_temp.bk('1', 'confirmed', 2);
select is(pg_temp.booked(), 2, 'a confirmed booking of 2 rooms counts 2');
select pg_temp.bk('2', 'hold', 1, p_hold => interval '10 minutes');
select is(pg_temp.booked(), 3, 'an open hold counts');
select pg_temp.bk('3', 'pending_payment', 1, p_hold => interval '-1 second');
select is(pg_temp.booked(), 3, 'a hold that expired a second ago does not count, even before the expiry job');
select pg_temp.bk('4', 'hold', 1, p_hold => interval '10 minutes', p_released => true);
select is(pg_temp.booked(), 3, 'a released hold does not count');
select pg_temp.bk('5', 'cancelled');
select pg_temp.bk('6', 'expired');
select pg_temp.bk('7', 'checked_out');
select is(pg_temp.booked(), 3, 'cancelled, expired and checked-out bookings do not count');
select pg_temp.bk('8', 'checked_in', 1, 'c4000000-0000-0000-0000-000000000002');
select is(pg_temp.booked(), 4, 'a checked-in booking counts');
select is((select rooms_left from public.search_availability(private.resort_today() + 20, private.resort_today() + 21, 2, 0, 1)
           where room_type_id = 'a4000000-0000-0000-0000-000000000001'), 1, 'search shows 5 - 4 = 1 room left');
insert into public.booking_rooms (booking_id, room_id)
values ('b4000000-0000-0000-0000-000000000001', (select id from public.rooms where room_number = 'B1'));

-- ---------------------------------------------------------------- customers see only their own
set local role authenticated;
set local request.jwt.claims to '{"sub":"c4000000-0000-0000-0000-000000000002","role":"authenticated"}';
select is((select count(*) from public.bookings where room_type_id = 'a4000000-0000-0000-0000-000000000001')::int, 1, 'guest two sees only their own booking');
select is((select count(*) from public.booking_nights where room_type_id = 'a4000000-0000-0000-0000-000000000001')::int, 1, 'guest two sees only their own nights');
select is((select count(*) from public.booking_guests where full_name like 'Lead %')::int, 1, 'guest two sees only their own guests');
select is((select count(*) from public.inventory_holds)::int, 0, 'guest two sees no holds (has none)');
set local request.jwt.claims to '{"sub":"c4000000-0000-0000-0000-000000000001","role":"authenticated"}';
select is((select count(*) from public.bookings where room_type_id = 'a4000000-0000-0000-0000-000000000001')::int, 7, 'guest one sees their 7 bookings');
select is((select count(*) from public.booking_rooms)::int, 0, 'customers never see room assignments, even their own');
select is((select count(*) from public.inventory_holds)::int, 3, 'guest one sees the expiry of their own 3 holds (for the countdown)');
select throws_ok($$ update public.bookings set status = 'confirmed' $$, '42501', null, 'customers cannot update bookings');
select throws_ok($$ insert into public.booking_guests (booking_id, full_name) values ('b4000000-0000-0000-0000-000000000001', 'X') $$,
  '42501', null, 'customers cannot insert guests');
select throws_ok($$ delete from public.booking_nights $$, '42501', null, 'customers cannot delete nights');
select throws_ok($$ insert into public.inventory_holds (booking_id, expires_at) values ('b4000000-0000-0000-0000-000000000001', now()) $$,
  '42501', null, 'customers cannot create holds');
select throws_ok($$ insert into public.booking_rooms (booking_id, room_id) values ('b4000000-0000-0000-0000-000000000001', (select id from public.rooms limit 1)) $$,
  '42501', null, 'customers cannot assign rooms');

-- ---------------------------------------------------------------- staff
set local request.jwt.claims to '{"sub":"c4000000-0000-0000-0000-00000000000f","role":"authenticated"}';
select is((select count(*) from public.bookings where room_type_id = 'a4000000-0000-0000-0000-000000000001')::int, 8, 'front desk (bookings.view) sees all bookings');
select is((select count(*) from public.booking_rooms where booking_id = 'b4000000-0000-0000-0000-000000000001')::int, 1, 'front desk sees room assignments');
select is((select count(*) from public.inventory_holds where booking_id::text like 'b4000000-%')::int, 3, 'front desk sees holds');
select throws_ok($$ update public.bookings set status = 'cancelled' $$, '42501', null, 'staff change bookings only through functions');
set local request.jwt.claims to '{"sub":"c4000000-0000-0000-0000-00000000000e","role":"authenticated"}';
select is((select count(*) from public.bookings)::int, 0, 'an editor sees no bookings');

-- ---------------------------------------------------------------- anon
reset role;
reset request.jwt.claims;
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select throws_ok($$ select count(*) from public.bookings $$, '42501', null, 'anon cannot read bookings');
select throws_ok($$ select count(*) from public.inventory_holds $$, '42501', null, 'anon cannot read holds');
reset role;
reset request.jwt.claims;

select * from finish();
rollback;
