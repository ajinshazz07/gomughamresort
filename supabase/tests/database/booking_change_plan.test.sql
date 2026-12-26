-- Breakfast on the checkout page: a held booking switches between the plans of its own room type.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at) values
  ('00000000-0000-0000-0000-000000000000','c8000000-0000-0000-0000-000000000001','authenticated','authenticated','cp-1@test.local','{"full_name":"Guest One"}',now(),now()),
  ('00000000-0000-0000-0000-000000000000','c8000000-0000-0000-0000-000000000002','authenticated','authenticated','cp-2@test.local','{"full_name":"Guest Two"}',now(),now());
insert into public.room_types (id, name, slug, max_adults, max_children, max_occupancy, active)
values ('a8000000-0000-0000-0000-000000000001', 'Plan T', 'pgtap-plan', 2, 1, 3, true);
insert into public.rooms (room_type_id, room_number) select 'a8000000-0000-0000-0000-000000000001', 'P' || g from generate_series(1, 4) g;
insert into public.rate_plans (id, room_type_id, name, meal_plan, sort_order) values
  ('e8000000-0000-0000-0000-000000000001', 'a8000000-0000-0000-0000-000000000001', 'Room only P', 'room_only', 1),
  ('e8000000-0000-0000-0000-000000000002', 'a8000000-0000-0000-0000-000000000001', 'B and B P', 'breakfast', 2);
insert into public.daily_rates (rate_plan_id, stay_date, price_minor)
select 'e8000000-0000-0000-0000-000000000001', private.resort_today() + g, 500000 from generate_series(0, 30) g;
insert into public.daily_rates (rate_plan_id, stay_date, price_minor)
select 'e8000000-0000-0000-0000-000000000002', private.resort_today() + g, 600000 from generate_series(0, 30) g;

create temp table h (k serial primary key, id uuid);
grant all on h to authenticated;
grant usage on sequence h_k_seq to authenticated;
create function pg_temp.hold() returns uuid language plpgsql security definer as $$
declare id uuid;
begin
  select booking_id into id from public.create_booking_hold('e8000000-0000-0000-0000-000000000001',
    private.resort_today() + 3, private.resort_today() + 5, 2, 0, 1);
  insert into h (id) values (id);
  return id;
end $$;
grant execute on function pg_temp.hold() to authenticated;
create function pg_temp.last() returns uuid language sql stable as $$ select id from h order by k desc limit 1 $$;
grant execute on function pg_temp.last() to authenticated;

-- Expected quote, read as the owner: customers can't read daily_rates (rolled back).
create function pg_temp.breakfast_total() returns bigint language sql stable security definer as $$
  select (sum(price_minor) + sum(private.gst_minor(price_minor, tax_rule)))::bigint
  from public.daily_rates where rate_plan_id = 'e8000000-0000-0000-0000-000000000002'
    and stay_date >= private.resort_today() + 3 and stay_date < private.resort_today() + 5 $$;
grant execute on function pg_temp.breakfast_total() to authenticated;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"c8000000-0000-0000-0000-000000000001","role":"authenticated"}', true);

select lives_ok($$ select pg_temp.hold() $$, 'hold the room only plan');
select is((select count(*)::int from public.quote_hold_rate_plans(pg_temp.last())), 2, 'both plans of the room type are offered');
select is((select total_minor from public.quote_hold_rate_plans(pg_temp.last()) where meal_plan = 'breakfast'),
          pg_temp.breakfast_total(),
          'the breakfast quote is the plan price plus GST for the two nights');

select lives_ok($$ select public.change_hold_rate_plan(pg_temp.last(), 'e8000000-0000-0000-0000-000000000002') $$, 'switch to bed and breakfast');
select is((select meal_plan::text from public.bookings where id = pg_temp.last()), 'breakfast', 'the booking is on the breakfast plan');
select is((select total_minor from public.bookings where id = pg_temp.last()),
          (select total_minor from public.quote_hold_rate_plans(pg_temp.last()) where meal_plan = 'breakfast'), 'the total is the quoted total');
select is((select sum(price_minor)::int from public.booking_nights where booking_id = pg_temp.last()), 1200000, 'the nights are re-priced');
select is((select count(*)::int from public.booking_nights where booking_id = pg_temp.last()), 2, 'still two nights');
select lives_ok($$ select public.change_hold_rate_plan(pg_temp.last(), 'e8000000-0000-0000-0000-000000000001') $$, 'switch back to room only');
select is((select sum(price_minor)::int from public.booking_nights where booking_id = pg_temp.last()), 1000000, 'back to the room only prices');
select throws_ok($$ select public.change_hold_rate_plan(pg_temp.last(), gen_random_uuid()) $$, '22023', null, 'an unknown plan is refused');

-- Another guest can neither see nor change it
select set_config('request.jwt.claims', '{"sub":"c8000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
select throws_ok($$ select public.change_hold_rate_plan(pg_temp.last(), 'e8000000-0000-0000-0000-000000000002') $$, '42501', null, 'not the owner: change refused');
select throws_ok($$ select * from public.quote_hold_rate_plans(pg_temp.last()) $$, '42501', null, 'not the owner: quote refused');

-- Once details are entered the plan is fixed
select set_config('request.jwt.claims', '{"sub":"c8000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select lives_ok($$ select public.complete_booking(pg_temp.last(), 'Guest One', 'one@example.test', '+91 98470 11111', '') $$, 'details entered');
select throws_ok($$ select public.change_hold_rate_plan(pg_temp.last(), 'e8000000-0000-0000-0000-000000000002') $$, 'KR002', null, 'after details the plan can''t change');

select * from finish();
rollback;
