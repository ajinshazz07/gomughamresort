-- Phase 3: calculated availability, prices with GST, the inventory calendar, guests list, rate limit.
-- Nights are check_in <= stay_date < check_out (spec §7). Day 0 below is resort today + 10.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- ---------------------------------------------------------------- setup (as postgres)
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at) values
  ('00000000-0000-0000-0000-000000000000','c4000000-0000-0000-0000-00000000000e','authenticated','authenticated','av-staff-e@test.local','{"full_name":"Editor"}',now(),now()),
  ('00000000-0000-0000-0000-000000000000','c4000000-0000-0000-0000-00000000000f','authenticated','authenticated','av-staff-f@test.local','{"full_name":"Front"}',now(),now()),
  ('00000000-0000-0000-0000-000000000000','c4000000-0000-0000-0000-00000000000c','authenticated','authenticated','av-guest@test.local','{"full_name":"Asha Guest"}',now(),now());
update public.profiles set role = 'editor'     where id = 'c4000000-0000-0000-0000-00000000000e';
update public.profiles set role = 'front_desk' where id = 'c4000000-0000-0000-0000-00000000000f';

-- Day 0 and a fixture maker: an active room type with N physical rooms, one active plan,
-- and a price for days 0..9.
create function pg_temp.d(n int) returns date language sql stable as $$ select private.resort_today() + 10 + n $$;

create function pg_temp.mk(p_slug text, p_rooms int, p_adults int default 2, p_children int default 1, p_occ int default 3,
                           p_price int default 600000)
returns uuid language plpgsql as $$
declare rt uuid; rp uuid;
begin
  insert into public.room_types (name, slug, max_adults, max_children, max_occupancy, active)
  values (p_slug, p_slug, p_adults, p_children, p_occ, true) returning id into rt;
  insert into public.rooms (room_type_id, room_number)
  select rt, left(md5(p_slug), 6) || g from generate_series(1, p_rooms) g;
  insert into public.rate_plans (room_type_id, name) values (rt, 'Plan ' || p_slug) returning id into rp;
  insert into public.daily_rates (rate_plan_id, stay_date, price_minor)
  select rp, pg_temp.d(g), p_price from generate_series(0, 9) g;
  return rt;
end $$;

create function pg_temp.plan(rt uuid) returns uuid language sql as $$ select id from public.rate_plans where room_type_id = rt limit 1 $$;

create function pg_temp.offers(rt uuid, ci int, co int, adults int default 2, children int default 0, nrooms int default 1)
returns setof record language sql as $$
  select s.nights, s.subtotal_minor, s.tax_minor, s.total_minor, s.rooms_left
  from public.search_availability(pg_temp.d(ci), pg_temp.d(co), adults, children, nrooms) s
  where s.room_type_id = rt
$$;

create function pg_temp.n(rt uuid, ci int, co int, adults int default 2, children int default 0, nrooms int default 1)
returns int language sql as $$
  select count(*)::int from public.search_availability(pg_temp.d(ci), pg_temp.d(co), adults, children, nrooms) s
  where s.room_type_id = rt
$$;

create temp table fx (k text primary key, rt uuid);
insert into fx values
  ('base', pg_temp.mk('av-base', 3)),
  ('stop', pg_temp.mk('av-stop', 3)),
  ('gap', pg_temp.mk('av-gap', 3)),
  ('ooo', pg_temp.mk('av-ooo', 3)),
  ('gst', pg_temp.mk('av-gst', 3)),
  ('cal', pg_temp.mk('av-cal', 3)),
  ('cta', pg_temp.mk('av-cta', 3)),
  ('min', pg_temp.mk('av-min', 3)),
  ('off', pg_temp.mk('av-off', 3)),
  ('offplan', pg_temp.mk('av-offplan', 3));
grant select on fx to anon, authenticated;
grant execute on function private.resort_today() to authenticated; -- test only (rolled back)
create function pg_temp.rt(key text) returns uuid language sql as $$ select rt from fx where k = key $$;

-- ---------------------------------------------------------------- happy path
select results_eq(
  $$ select * from pg_temp.offers(pg_temp.rt('base'), 0, 2) as (nights int, subtotal bigint, tax bigint, total bigint, rooms_left int) $$,
  $$ values (2, 1200000::bigint, 60000::bigint, 1260000::bigint, 3) $$,
  '2-night stay: two nights priced, 5% GST, total = subtotal + tax, 3 rooms left');
select results_eq(
  $$ select subtotal, tax from pg_temp.offers(pg_temp.rt('base'), 4, 6, 3, 0, 2) as (nights int, subtotal bigint, tax bigint, total bigint, rooms_left int) $$,
  $$ values (2400000::bigint, 120000::bigint) $$,
  '2 rooms × 2 nights are both charged');

-- ---------------------------------------------------------------- RF#1: one bad night in the middle
update public.daily_rates set stop_sell = true where rate_plan_id = pg_temp.plan(pg_temp.rt('stop')) and stay_date = pg_temp.d(2);
select is(pg_temp.n(pg_temp.rt('stop'), 0, 5), 0, 'stop-sell on night 3 of 5 hides the room type');
delete from public.daily_rates where rate_plan_id = pg_temp.plan(pg_temp.rt('gap')) and stay_date = pg_temp.d(1);
select is(pg_temp.n(pg_temp.rt('gap'), 0, 5), 0, 'a night with no price hides the room type');
insert into public.daily_inventory (room_type_id, stay_date, out_of_order) values (pg_temp.rt('ooo'), pg_temp.d(3), 3);
select is(pg_temp.n(pg_temp.rt('ooo'), 0, 5), 0, 'no rooms left on night 4 hides the room type');
select is(pg_temp.n(pg_temp.rt('ooo'), 0, 3), 1, 'the same type is sold for nights before the closure');

-- ---------------------------------------------------------------- RF#2: check-out night and date edges
update public.daily_rates set stop_sell = true where rate_plan_id = pg_temp.plan(pg_temp.rt('base')) and stay_date = pg_temp.d(2);
select is(pg_temp.n(pg_temp.rt('base'), 0, 2), 1, 'the check-out date is not a night of the stay');
select throws_ok($$ select * from public.search_availability(private.resort_today() + 5, private.resort_today() + 5, 2, 0, 1) $$,
  '22023', 'Check-out must be after check-in.', 'check-out = check-in is refused');
select throws_ok($$ select * from public.search_availability(private.resort_today() - 1, private.resort_today() + 1, 2, 0, 1) $$,
  '22023', 'Check-in can''t be in the past.', 'yesterday is refused');
select lives_ok($$ select * from public.search_availability(private.resort_today(), private.resort_today() + 1, 2, 0, 1) $$,
  'today (resort time) is allowed');
select throws_ok($$ select * from public.search_availability(private.resort_today() + 1, private.resort_today() + 32, 2, 0, 1) $$,
  '22023', 'Stays can be at most 30 nights.', '31 nights is refused');
select throws_ok($$ select * from public.search_availability(private.resort_today() + 366, private.resort_today() + 367, 2, 0, 1) $$,
  '22023', 'Bookings open up to 365 days ahead.', 'more than 365 days ahead is refused');
select throws_ok($$ select * from public.search_availability(private.resort_today() + 1, private.resort_today() + 2, 2, 0, 6) $$,
  '22023', 'Choose 1 to 5 rooms.', '6 rooms is refused');
select throws_ok($$ select * from public.search_availability(private.resort_today() + 1, private.resort_today() + 2, 1, 0, 2) $$,
  '22023', 'Each room needs at least one adult.', '2 rooms with 1 adult is refused');
select is(private.resort_today(), (now() at time zone 'Asia/Kolkata')::date, 'resort today is the Asia/Kolkata date');

-- ---------------------------------------------------------------- RF#3: GST boundary
select is(private.gst_minor(750000, 'gst_hotel'), 37500, '₹7,500.00 → 5%');
select is(private.gst_minor(750001, 'gst_hotel'), 135000, '₹7,500.01 → 18%, rounded to whole paise');
select is(private.gst_minor(750000, 'none'), 0, 'tax rule none → no tax');
select is(private.gst_minor(333, 'gst_hotel'), 17, '5% of 333 paise rounds to 17');
update public.daily_rates set price_minor = 750001 where rate_plan_id = pg_temp.plan(pg_temp.rt('gst')) and stay_date = pg_temp.d(1);
select results_eq(
  $$ select subtotal, tax, total from pg_temp.offers(pg_temp.rt('gst'), 0, 2) as (nights int, subtotal bigint, tax bigint, total bigint, rooms_left int) $$,
  $$ values (1350001::bigint, 165000::bigint, 1515001::bigint) $$,
  'each night is taxed by its own slab');

-- ---------------------------------------------------------------- RF#4: inventory never below zero
insert into public.daily_inventory (room_type_id, stay_date, out_of_order) values (pg_temp.rt('cal'), pg_temp.d(0), 5);
insert into public.daily_inventory (room_type_id, stay_date, manual_adjustment) values (pg_temp.rt('cal'), pg_temp.d(1), -1);
insert into public.daily_inventory (room_type_id, stay_date, total_rooms) values (pg_temp.rt('cal'), pg_temp.d(2), 1);
select is(private.available_rooms(pg_temp.rt('cal'), pg_temp.d(0)), 0, 'out of order above total shows 0, not negative');
select is(private.available_rooms(pg_temp.rt('cal'), pg_temp.d(1)), 2, 'adjustment −1 → 2');
select is(private.available_rooms(pg_temp.rt('cal'), pg_temp.d(2)), 1, 'total override 1 → 1');
select is(private.available_rooms(pg_temp.rt('cal'), pg_temp.d(3)), 3, 'no row → number of physical rooms');
update public.rooms set status = 'retired' where id = (select id from public.rooms where room_type_id = pg_temp.rt('cal') limit 1);
select is(private.available_rooms(pg_temp.rt('cal'), pg_temp.d(3)), 2, 'retiring a room lowers the default total');

set local role authenticated;
set local request.jwt.claims to '{"sub":"c4000000-0000-0000-0000-00000000000f","role":"authenticated"}';
select results_eq(
  format($$ select stay_date, total_rooms, is_default_total, out_of_order, manual_adjustment, booked, available
            from public.inventory_calendar(%L, %L, %L) $$, pg_temp.rt('cal'), pg_temp.d(0), pg_temp.d(3)),
  format($$ values (%L::date, 2, true, 5, 0, 0, 0), (%L::date, 2, true, 0, -1, 0, 1), (%L::date, 1, false, 0, 0, 0, 1), (%L::date, 2, true, 0, 0, 0, 2) $$,
         pg_temp.d(0), pg_temp.d(1), pg_temp.d(2), pg_temp.d(3)),
  'front desk reads the calendar: totals, closures and calculated availability');
select throws_ok(format($$ select * from public.inventory_calendar(%L, %L, %L) $$, pg_temp.rt('cal'), pg_temp.d(0), pg_temp.d(100)),
  '22023', null, 'calendar range is at most 93 days');
reset role;
reset request.jwt.claims;

-- ---------------------------------------------------------------- arrival rules
update public.daily_rates set closed_to_arrival = true where rate_plan_id = pg_temp.plan(pg_temp.rt('cta')) and stay_date = pg_temp.d(1);
select is(pg_temp.n(pg_temp.rt('cta'), 1, 3), 0, 'closed to arrival on the arrival date → not sold');
select is(pg_temp.n(pg_temp.rt('cta'), 0, 3), 1, 'closed to arrival on a middle night → still sold');
update public.daily_rates set min_stay = 3 where rate_plan_id = pg_temp.plan(pg_temp.rt('min')) and stay_date = pg_temp.d(0);
select is(pg_temp.n(pg_temp.rt('min'), 0, 2), 0, 'min stay 3 on arrival: 2 nights not sold');
select is(pg_temp.n(pg_temp.rt('min'), 0, 3), 1, 'min stay 3 on arrival: 3 nights sold');

-- ---------------------------------------------------------------- capacity
select is(pg_temp.n(pg_temp.rt('base'), 4, 6, 3, 0, 1), 0, '3 adults do not fit one room for 2 adults');
select is(pg_temp.n(pg_temp.rt('base'), 4, 6, 3, 0, 2), 1, '3 adults fit two rooms');
select is(pg_temp.n(pg_temp.rt('base'), 4, 6, 2, 2, 1), 0, '2 adults + 2 children exceed 1 child per room');
select is(pg_temp.n(pg_temp.rt('base'), 4, 6, 2, 1, 1), 1, '2 adults + 1 child fit');
select is(pg_temp.n(pg_temp.rt('base'), 4, 6, 4, 0, 4), 0, '4 rooms when only 3 exist → not sold');

-- ---------------------------------------------------------------- inactive types and plans
update public.room_types set active = false where id = pg_temp.rt('off');
select is(pg_temp.n(pg_temp.rt('off'), 0, 2), 0, 'inactive room type is not sold');
update public.rate_plans set active = false where room_type_id = pg_temp.rt('offplan');
select is(pg_temp.n(pg_temp.rt('offplan'), 0, 2), 0, 'inactive rate plan is not sold');

-- ---------------------------------------------------------------- permissions
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select throws_ok($$ select * from public.search_availability(current_date + 10, current_date + 12, 2, 0, 1) $$,
  '42501', null, 'anon cannot call search_availability directly (only via the rate-limited API)');
select throws_ok(format($$ select * from public.inventory_calendar(%L, %L, %L) $$, (select rt from fx where k = 'cal'), current_date, current_date),
  '42501', null, 'anon cannot read the inventory calendar');
select throws_ok($$ select * from public.list_guests('', 1, null) $$, '42501', null, 'anon cannot list guests');
reset role;
reset request.jwt.claims;

set local role authenticated;
set local request.jwt.claims to '{"sub":"c4000000-0000-0000-0000-00000000000e","role":"authenticated"}';
select throws_ok(format($$ select * from public.inventory_calendar(%L, %L, %L) $$, (select rt from fx where k = 'cal'), current_date, current_date),
  '42501', null, 'editor cannot read the inventory calendar');
select throws_ok($$ select * from public.list_guests('', 1, null) $$, '42501', null, 'editor cannot list guests');
reset role;
reset request.jwt.claims;

set local role authenticated;
set local request.jwt.claims to '{"sub":"c4000000-0000-0000-0000-00000000000f","role":"authenticated"}';
select results_eq($$ select full_name, email, total_count from public.list_guests('av-', 1, null) $$,
  $$ values ('Asha Guest'::text, 'av-guest@test.local'::text, 1::bigint) $$,
  'front desk finds the guest by part of the email; staff accounts are not listed');
select is((select count(*)::int from public.list_guests('ASHA', 1, null)), 1, 'search by name ignores case');
select is((select count(*)::int from public.list_guests('%', 1, null) where email = 'av-staff-e@test.local'), 0, '% is matched literally');
select is((select full_name from public.list_guests('', 1, 'c4000000-0000-0000-0000-00000000000c')), 'Asha Guest', 'one guest by id');
select is((select count(*)::int from public.list_guests('', 1, 'c4000000-0000-0000-0000-00000000000e')), 0, 'a staff id returns nothing');
reset role;
reset request.jwt.claims;

select ok(has_function_privilege('service_role', 'public.hit_rate_limit(text,int,int)', 'execute'), 'service role can count requests');
select ok(not has_function_privilege('anon', 'public.hit_rate_limit(text,int,int)', 'execute'), 'anon cannot call the rate limiter');
select ok(not has_function_privilege('authenticated', 'public.search_availability(date,date,int,int,int)', 'execute'), 'signed-in users cannot skip the API either');
select ok(has_function_privilege('service_role', 'public.search_availability(date,date,int,int,int)', 'execute'), 'the server can search');
select ok(exists (select 1 from pg_indexes where schemaname = 'private' and tablename = 'rate_limits' and indexdef like '%(window_start)%'), 'old rate-limit rows are found by index');
select ok(not has_function_privilege('authenticated', 'public.hit_rate_limit(text,int,int)', 'execute'), 'authenticated cannot call the rate limiter');
select results_eq($$ values (public.hit_rate_limit('pgtap', 2, 60)), (public.hit_rate_limit('pgtap', 2, 60)), (public.hit_rate_limit('pgtap', 2, 60)) $$,
  $$ values (true), (true), (false) $$, 'third hit in the window is refused');

select * from finish();
rollback;
