-- Phase 4 review fixes: payment window, rooms waiting per customer, a booking rate limit the API can't be skipped around.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at) values
  ('00000000-0000-0000-0000-000000000000','c7000000-0000-0000-0000-000000000001','authenticated','authenticated','rf-1@test.local','{"full_name":"Guest One"}',now(),now()),
  ('00000000-0000-0000-0000-000000000000','c7000000-0000-0000-0000-000000000002','authenticated','authenticated','rf-2@test.local','{"full_name":"Guest Two"}',now(),now());
insert into public.room_types (id, name, slug, max_adults, max_children, max_occupancy, active)
values ('a7000000-0000-0000-0000-000000000001', 'Review T', 'pgtap-review', 2, 1, 3, true);
insert into public.rooms (room_type_id, room_number) select 'a7000000-0000-0000-0000-000000000001', 'R' || g from generate_series(1, 12) g;
insert into public.rate_plans (id, room_type_id, name) values ('e7000000-0000-0000-0000-000000000001', 'a7000000-0000-0000-0000-000000000001', 'Room only R');
insert into public.daily_rates (rate_plan_id, stay_date, price_minor)
select 'e7000000-0000-0000-0000-000000000001', private.resort_today() + g, 500000 from generate_series(0, 30) g;

create temp table h (k serial primary key, id uuid);
grant all on h to authenticated;
grant usage on sequence h_k_seq to authenticated;
create function pg_temp.hold(rooms int) returns uuid language plpgsql security definer as $$
declare id uuid;
begin
  select booking_id into id from public.create_booking_hold('e7000000-0000-0000-0000-000000000001',
    private.resort_today() + 3, private.resort_today() + 4, greatest(2, rooms), 0, rooms);
  insert into h (id) values (id);
  return id;
end $$;
grant execute on function pg_temp.hold(int) to authenticated;
create function pg_temp.last() returns uuid language sql stable as $$ select id from h order by k desc limit 1 $$;
grant execute on function pg_temp.last() to authenticated;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"c7000000-0000-0000-0000-000000000001","role":"authenticated"}', true);

-- Important 1: after details, the rooms are kept 24 hours (until online payment exists)
select lives_ok($$ select pg_temp.hold(1) $$, 'hold one room');
select lives_ok($$ select public.complete_booking(pg_temp.last(), 'Guest One', 'one@example.test', '+91 98470 11111', '') $$, 'details entered');
reset role;
select ok((select expires_at between now() + interval '23 hours 59 minutes' and now() + interval '24 hours 1 minute'
           from public.inventory_holds where booking_id = (select id from h order by k limit 1)), 'pending payment is kept for 24 hours');

-- Important 2a: at most 5 rooms waiting per customer
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"c7000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select lives_ok($$ select pg_temp.hold(4) $$, 'a second booking brings the waiting rooms to 5');
select throws_ok($$ select pg_temp.hold(1) $$, 'KR003', 'You already have 5 rooms waiting. Finish or cancel a booking first.', 'a sixth waiting room is refused');

-- Important 2b: 10 holds a minute per customer, counted in the database (direct RPC calls included)
select set_config('request.jwt.claims', '{"sub":"c7000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
select lives_ok($$ select public.cancel_booking(pg_temp.hold(1), 'test') from generate_series(1, 10) $$, 'ten holds in a minute are fine');
select throws_ok($$ select pg_temp.hold(1) $$, 'KR003', 'Too many booking attempts. Try again in a minute.', 'the eleventh hold in a minute is refused');

select * from finish();
rollback;
