-- Phase 3: room types, rooms, rate plans, daily rates, daily inventory, booking sources.
-- Follows docs/architecture/roles-and-permissions.md §5 (Phase 3 rows) and §9.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- ---------------------------------------------------------------- setup (as postgres)
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at) values
  ('00000000-0000-0000-0000-000000000000','c3000000-0000-0000-0000-00000000000e','authenticated','authenticated','rm-e@test.local','{"full_name":"Editor"}',now(),now()),
  ('00000000-0000-0000-0000-000000000000','c3000000-0000-0000-0000-00000000000f','authenticated','authenticated','rm-f@test.local','{"full_name":"Front"}',now(),now()),
  ('00000000-0000-0000-0000-000000000000','c3000000-0000-0000-0000-00000000000b','authenticated','authenticated','rm-m@test.local','{"full_name":"Manager"}',now(),now()),
  ('00000000-0000-0000-0000-000000000000','c3000000-0000-0000-0000-00000000000c','authenticated','authenticated','rm-c@test.local','{"full_name":"Guest One"}',now(),now());
update public.profiles set role = 'editor'     where id = 'c3000000-0000-0000-0000-00000000000e';
update public.profiles set role = 'front_desk' where id = 'c3000000-0000-0000-0000-00000000000f';
update public.profiles set role = 'manager'    where id = 'c3000000-0000-0000-0000-00000000000b';

insert into public.media_library (id, storage_path, file_name, mime_type, size_bytes, alt_text)
values ('d3000000-0000-0000-0000-000000000001', 'test/room.jpg', 'room.jpg', 'image/jpeg', 1000, 'Room');

insert into public.room_types (id, name, slug, max_adults, max_children, max_occupancy, active) values
  ('a3000000-0000-0000-0000-000000000001', 'Active T', 'pgtap-active', 2, 1, 3, true),
  ('a3000000-0000-0000-0000-000000000002', 'Hidden T', 'pgtap-hidden', 2, 0, 2, false);
insert into public.room_type_images (room_type_id, media_id, sort_order) values
  ('a3000000-0000-0000-0000-000000000001', 'd3000000-0000-0000-0000-000000000001', 0),
  ('a3000000-0000-0000-0000-000000000002', 'd3000000-0000-0000-0000-000000000001', 0);
insert into public.rooms (id, room_type_id, room_number) values
  ('b3000000-0000-0000-0000-000000000001', 'a3000000-0000-0000-0000-000000000001', 'T901');
insert into public.rate_plans (id, room_type_id, name, active) values
  ('e3000000-0000-0000-0000-000000000001', 'a3000000-0000-0000-0000-000000000001', 'Room only T', true),
  ('e3000000-0000-0000-0000-000000000002', 'a3000000-0000-0000-0000-000000000001', 'Old plan T', false);
insert into public.daily_rates (rate_plan_id, stay_date, price_minor) values
  ('e3000000-0000-0000-0000-000000000001', '2030-01-01', 650000);
insert into public.daily_inventory (room_type_id, stay_date, out_of_order) values
  ('a3000000-0000-0000-0000-000000000001', '2030-01-01', 1);

-- ---------------------------------------------------------------- structure
select ok((select relrowsecurity from pg_class where oid = 'public.room_types'::regclass), 'RLS on room_types');
select ok((select relrowsecurity from pg_class where oid = 'public.room_type_images'::regclass), 'RLS on room_type_images');
select ok((select relrowsecurity from pg_class where oid = 'public.rooms'::regclass), 'RLS on rooms');
select ok((select relrowsecurity from pg_class where oid = 'public.rate_plans'::regclass), 'RLS on rate_plans');
select ok((select relrowsecurity from pg_class where oid = 'public.daily_rates'::regclass), 'RLS on daily_rates');
select ok((select relrowsecurity from pg_class where oid = 'public.daily_inventory'::regclass), 'RLS on daily_inventory');
select ok((select relrowsecurity from pg_class where oid = 'public.booking_sources'::regclass), 'RLS on booking_sources');
select is((select count(*) from public.booking_sources)::int, 8, '8 booking sources seeded (Phase 6 adds ota_other)');
select throws_ok(
  $$ insert into public.room_types (name, slug, max_adults, max_children, max_occupancy) values ('Bad', 'pgtap-bad', 2, 1, 4) $$,
  '23514', null, 'max occupancy above adults + children is refused');
select throws_ok(
  $$ insert into public.daily_rates (rate_plan_id, stay_date, price_minor) values ('e3000000-0000-0000-0000-000000000001', '2030-01-02', 0) $$,
  '23514', null, 'a zero price is refused');
select throws_ok(
  $$ insert into public.daily_rates (rate_plan_id, stay_date, price_minor) values ('e3000000-0000-0000-0000-000000000001', '2030-01-01', 700000) $$,
  '23505', null, 'one price per plan per night');
select throws_ok(
  $$ insert into public.cms_sections (page_id, section_type, content_json)
     select id, 'nope', '{}' from public.cms_pages limit 1 $$,
  '23514', null, 'unknown section types are still refused');
select lives_ok(
  $$ insert into public.cms_sections (page_id, section_type, content_json)
     select id, 'room_cards', '{"roomTypeIds":[]}' from public.cms_pages limit 1 $$,
  'room_cards is a section type');

-- ---------------------------------------------------------------- anon
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select is((select count(*) from public.room_types where slug like 'pgtap-%')::int, 1, 'anon sees only active room types');
select is((select count(*) from public.room_type_images where media_id = 'd3000000-0000-0000-0000-000000000001')::int, 1, 'anon sees images of active room types only');
select is((select count(*) from (select id, name, meal_plan, cancellation_policy from public.rate_plans
  where room_type_id = 'a3000000-0000-0000-0000-000000000001') x)::int, 1, 'anon sees active rate plans');
select throws_ok($$ select created_at from public.rate_plans $$, '42501', null, 'anon reads only public rate plan columns');
select throws_ok($$ select * from public.daily_rates $$, '42501', null, 'anon cannot read daily rates');
select throws_ok($$ select * from public.daily_inventory $$, '42501', null, 'anon cannot read inventory');
select throws_ok($$ select * from public.rooms $$, '42501', null, 'anon cannot read physical rooms');
select throws_ok($$ select * from public.booking_sources $$, '42501', null, 'anon cannot read booking sources');
reset role;
reset request.jwt.claims;

-- ---------------------------------------------------------------- manager
set local role authenticated;
set local request.jwt.claims to '{"sub":"c3000000-0000-0000-0000-00000000000b","role":"authenticated"}';
select lives_ok($$ insert into public.room_types (id, name, slug, max_adults, max_children, max_occupancy) values
  ('a3000000-0000-0000-0000-000000000003', 'Mgr T', 'pgtap-mgr', 2, 2, 4) $$, 'manager creates a room type');
select lives_ok($$ insert into public.rooms (room_type_id, room_number) values ('a3000000-0000-0000-0000-000000000003', 'T902') $$, 'manager adds a room');
select lives_ok($$ insert into public.rate_plans (id, room_type_id, name) values ('e3000000-0000-0000-0000-000000000003', 'a3000000-0000-0000-0000-000000000003', 'EP') $$, 'manager adds a rate plan');
select lives_ok($$ insert into public.daily_rates (rate_plan_id, stay_date, price_minor) values ('e3000000-0000-0000-0000-000000000003', '2030-01-01', 500000) $$, 'manager sets a price');
select lives_ok($$ insert into public.daily_inventory (room_type_id, stay_date, out_of_order) values ('a3000000-0000-0000-0000-000000000003', '2030-01-01', 1) $$, 'manager sets inventory');
select is((select count(*) from public.room_types where slug like 'pgtap-%')::int, 3, 'manager sees hidden room types');
select is((select count(*) from public.booking_sources)::int, 8, 'manager reads booking sources');
reset role;
reset request.jwt.claims;

-- ---------------------------------------------------------------- editor (rooms.view only)
set local role authenticated;
set local request.jwt.claims to '{"sub":"c3000000-0000-0000-0000-00000000000e","role":"authenticated"}';
select throws_ok($$ insert into public.room_types (name, slug, max_adults, max_children, max_occupancy) values ('Ed', 'pgtap-ed', 2, 0, 2) $$,
  '42501', null, 'editor cannot create room types');
select is((select count(*) from public.rooms where room_number = 'T901')::int, 1, 'editor sees physical rooms');
select is((select count(*) from public.daily_rates)::int, 0, 'editor cannot see rates');
select is((select count(*) from public.daily_inventory)::int, 0, 'editor cannot see inventory');
select is((select count(*) from public.booking_sources)::int, 0, 'editor cannot see booking sources');
reset role;
reset request.jwt.claims;

-- ---------------------------------------------------------------- front desk
set local role authenticated;
set local request.jwt.claims to '{"sub":"c3000000-0000-0000-0000-00000000000f","role":"authenticated"}';
select throws_ok($$ insert into public.daily_rates (rate_plan_id, stay_date, price_minor) values ('e3000000-0000-0000-0000-000000000001', '2030-01-05', 1000) $$,
  '42501', null, 'front desk cannot set prices');
select is((select count(*) from public.daily_rates where stay_date = '2030-01-01')::int, 2, 'front desk sees rates');
select is((select count(*) from public.daily_inventory where stay_date = '2030-01-01')::int, 2, 'front desk sees inventory');
select lives_ok($$ update public.rooms set status = 'dirty' where id = 'b3000000-0000-0000-0000-000000000001' $$, 'front desk sets a room status');
select throws_ok($$ update public.rooms set room_number = 'X1' where id = 'b3000000-0000-0000-0000-000000000001' $$,
  '42501', null, 'front desk cannot renumber a room');
select throws_ok($$ update public.rooms set status = 'retired' where id = 'b3000000-0000-0000-0000-000000000001' $$,
  '42501', null, 'front desk cannot retire a room');
update public.profiles set phone = '+91 98470 00001' where id = 'c3000000-0000-0000-0000-00000000000c';
update public.profiles set phone = '+91 98470 00002' where id = 'c3000000-0000-0000-0000-00000000000e';
select throws_ok($$ update public.profiles set role = 'admin' where id = 'c3000000-0000-0000-0000-00000000000c' $$,
  '42501', null, 'front desk cannot change a guest''s role');
reset role;
reset request.jwt.claims;
select is((select status::text from public.rooms where id = 'b3000000-0000-0000-0000-000000000001'), 'dirty', 'room status saved');
select is((select phone from public.profiles where id = 'c3000000-0000-0000-0000-00000000000c'), '+91 98470 00001', 'front desk edits a guest''s phone');
select isnt((select phone from public.profiles where id = 'c3000000-0000-0000-0000-00000000000e'), '+91 98470 00002', 'front desk cannot edit a staff member''s phone');

-- ---------------------------------------------------------------- customer
set local role authenticated;
set local request.jwt.claims to '{"sub":"c3000000-0000-0000-0000-00000000000c","role":"authenticated"}';
select is((select count(*) from public.rooms)::int, 0, 'customer sees no physical rooms');
select is((select count(*) from public.daily_rates)::int, 0, 'customer sees no rates');
select is((select count(*) from public.daily_inventory)::int, 0, 'customer sees no inventory');
select is((select count(*) from public.room_types where slug like 'pgtap-%')::int, 1, 'customer sees active room types only');
reset role;
reset request.jwt.claims;

-- ---------------------------------------------------------------- media usage
select ok(exists(select 1 from public.media_usage('d3000000-0000-0000-0000-000000000001') where kind = 'room type' and label = 'Active T'),
  'media_usage finds the room type');

select * from finish();
rollback;
