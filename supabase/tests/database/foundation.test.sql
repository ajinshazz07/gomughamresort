-- Phase 1 foundation: roles, permissions, profiles, resorts, audit log.
-- Follows docs/architecture/roles-and-permissions.md §2–§5 and §9.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- ---------------------------------------------------------------- setup (as postgres)
-- Isolate from admins already in the local database (dev accounts, e2e users).
-- Everything here is rolled back at the end.
alter table public.profiles disable trigger protect_profile_role;
update public.profiles set is_active = false where role = 'admin';
alter table public.profiles enable trigger protect_profile_role;

insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at) values
  ('00000000-0000-0000-0000-000000000000','11111111-1111-1111-1111-111111111111','authenticated','authenticated','a@test.local','{"full_name":"Asha"}',now(),now()),
  ('00000000-0000-0000-0000-000000000000','22222222-2222-2222-2222-222222222222','authenticated','authenticated','b@test.local','{"full_name":"Bindu"}',now(),now()),
  ('00000000-0000-0000-0000-000000000000','eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee','authenticated','authenticated','e@test.local','{"full_name":"Editor"}',now(),now()),
  ('00000000-0000-0000-0000-000000000000','ffffffff-ffff-ffff-ffff-ffffffffffff','authenticated','authenticated','f@test.local','{"full_name":"Front"}',now(),now()),
  ('00000000-0000-0000-0000-000000000000','33333333-3333-3333-3333-333333333333','authenticated','authenticated','m@test.local','{"full_name":"Manager"}',now(),now()),
  ('00000000-0000-0000-0000-000000000000','44444444-4444-4444-4444-444444444444','authenticated','authenticated','x@test.local','{"full_name":"Xavier"}',now(),now()),
  ('00000000-0000-0000-0000-000000000000','66666666-6666-6666-6666-666666666666','authenticated','authenticated','eve@test.local','{"role":"admin","full_name":"Eve"}',now(),now());

update public.profiles set role = 'editor'     where id = 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee';
update public.profiles set role = 'front_desk' where id = 'ffffffff-ffff-ffff-ffff-ffffffffffff';
update public.profiles set role = 'manager'    where id = '33333333-3333-3333-3333-333333333333';
update public.profiles set role = 'admin'      where id = '44444444-4444-4444-4444-444444444444';
insert into public.resorts (name, slug) values ('Test Resort', 'test-resort');
select set_config('test.profile_total', (select count(*) from public.profiles)::text, true);

-- ---------------------------------------------------------------- structure
select ok((select relrowsecurity from pg_class where oid = 'public.profiles'::regclass), 'RLS on profiles');
select ok((select relrowsecurity from pg_class where oid = 'public.permissions'::regclass), 'RLS on permissions');
select ok((select relrowsecurity from pg_class where oid = 'public.role_permissions'::regclass), 'RLS on role_permissions');
select ok((select relrowsecurity from pg_class where oid = 'public.resorts'::regclass), 'RLS on resorts');
select ok((select relrowsecurity from pg_class where oid = 'public.admin_audit_logs'::regclass), 'RLS on admin_audit_logs');

-- ---------------------------------------------------------------- matrix seeded (§3)
select is((select count(*) from public.permissions)::int, 28, '28 permission codes');
select is((select count(*) from public.role_permissions where role = 'admin')::int, 28, 'admin has every permission');
select is((select count(*) from public.role_permissions where role = 'customer')::int, 0, 'customer has no catalogue permissions');
select is((select count(*) from public.role_permissions where role = 'manager')::int, 25, 'manager has 25');
select is((select count(*) from public.role_permissions where role = 'front_desk')::int, 11, 'front_desk has 11');
select is((select count(*) from public.role_permissions where role = 'editor')::int, 6, 'editor has 6');
select ok(exists(select 1 from public.role_permissions where role = 'front_desk' and permission = 'bookings.update'), 'front_desk can update bookings');
select ok(not exists(select 1 from public.role_permissions where role = 'front_desk' and permission = 'bookings.cancel'), 'front_desk cannot cancel bookings');
select ok(exists(select 1 from public.role_permissions where role = 'editor' and permission = 'cms.publish'), 'editor can publish');
select ok(not exists(select 1 from public.role_permissions where role = 'editor' and permission = 'rates.view'), 'editor cannot see rates');
select ok(exists(select 1 from public.role_permissions where role = 'manager' and permission = 'refunds.create'), 'manager can refund');
select ok(not exists(select 1 from public.role_permissions where role = 'manager' and permission = 'staff.manage'), 'manager cannot manage staff');

-- ---------------------------------------------------------------- signup trigger
select is((select role::text from public.profiles where id = '66666666-6666-6666-6666-666666666666'), 'customer', 'role in signup metadata is ignored');
select is((select full_name from public.profiles where id = '66666666-6666-6666-6666-666666666666'), 'Eve', 'full_name copied from metadata');

-- ---------------------------------------------------------------- customer A
set local role authenticated;
set local request.jwt.claims to '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';

select is((select count(*) from public.profiles)::int, 1, 'customer sees only own profile');
update public.profiles set full_name = 'A2' where id = '11111111-1111-1111-1111-111111111111';
update public.profiles set full_name = 'hacked' where id = '22222222-2222-2222-2222-222222222222';
select throws_ok($$ update public.profiles set role = 'admin' where id = '11111111-1111-1111-1111-111111111111' $$, '42501', null, 'customer cannot change own role');
select throws_ok($$ update public.profiles set is_active = false where id = '11111111-1111-1111-1111-111111111111' $$, '42501', null, 'customer cannot change own is_active');
select is((select count(*) from public.admin_audit_logs)::int, 0, 'customer cannot read audit log');
select throws_ok($$ insert into public.admin_audit_logs (action, entity_type) values ('x', 'y') $$, '42501', null, 'customer cannot write audit log');
select is((select count(*) from public.role_permissions)::int, 0, 'customer cannot read role_permissions');
select is(public.has_permission('dashboard.view'), false, 'customer has no dashboard.view');
select is(public.get_my_permissions(), '{}'::text[], 'customer permissions are empty');
reset role;
reset request.jwt.claims;

select is((select full_name from public.profiles where id = '11111111-1111-1111-1111-111111111111'), 'A2', 'customer updated own full_name');
select is((select full_name from public.profiles where id = '22222222-2222-2222-2222-222222222222'), 'Bindu', 'customer cannot update another profile');

-- A future SECURITY DEFINER function (owned by postgres) must not let a signed-in user skip the role guard.
reset role;
reset request.jwt.claims;
create function public.test_definer_set_role(target uuid, r public.app_role) returns void
language sql security definer set search_path = '' as $$ update public.profiles set role = r where id = target $$;
grant execute on function public.test_definer_set_role(uuid, public.app_role) to authenticated;
set local role authenticated;
set local request.jwt.claims to '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
select throws_ok($$ select public.test_definer_set_role('22222222-2222-2222-2222-222222222222', 'admin') $$, '42501', null, 'a definer function does not make a signed-in caller trusted');
reset role;
reset request.jwt.claims;

-- ---------------------------------------------------------------- anon
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select is((select count(*) from public.resorts where slug = 'test-resort')::int, 1, 'anon can read resorts');
select throws_ok($$ insert into public.resorts (name, slug) values ('x', 'x') $$, '42501', null, 'anon cannot insert resorts');
select throws_ok($$ select count(*) from public.profiles $$, '42501', null, 'anon cannot read profiles');
select throws_ok($$ select public.has_permission('dashboard.view') $$, '42501', null, 'anon cannot call has_permission');
reset role;
reset request.jwt.claims;

-- ---------------------------------------------------------------- staff roles
set local role authenticated;
set local request.jwt.claims to '{"sub":"eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee","role":"authenticated"}';
select is(public.has_permission('dashboard.view'), true, 'editor has dashboard.view');
select is(public.has_permission('rates.view'), false, 'editor lacks rates.view');
select is(
  (select array_agg(p order by p) from unnest(public.get_my_permissions()) p),
  array['cms.edit','cms.publish','cms.view','dashboard.view','media.manage','rooms.view'],
  'editor permissions match the matrix');
select is((select count(*) from public.profiles)::int, 1, 'editor sees only own profile');
reset role;
reset request.jwt.claims;

set local role authenticated;
set local request.jwt.claims to '{"sub":"ffffffff-ffff-ffff-ffff-ffffffffffff","role":"authenticated"}';
select is(public.has_permission('dashboard.view'), true, 'front_desk has dashboard.view');
reset role;
reset request.jwt.claims;

set local role authenticated;
set local request.jwt.claims to '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}';
select is(public.has_permission('dashboard.view'), true, 'manager has dashboard.view');
select is((select count(*) from public.profiles)::int, current_setting('test.profile_total')::int, 'manager sees all profiles (guests.view)');
select throws_ok($$ update public.profiles set role = 'admin' where id = '22222222-2222-2222-2222-222222222222' $$, '42501', null, 'manager role change on a guest is refused (Phase 3: guests.manage reaches the row, the trigger refuses)');
select is((select count(*) from public.admin_audit_logs where entity_id = '22222222-2222-2222-2222-222222222222')::int, 0, 'manager''s refused role change wrote no audit row');
reset role;
reset request.jwt.claims;
select is((select role::text from public.profiles where id = '22222222-2222-2222-2222-222222222222'), 'customer', 'manager cannot change roles');

-- ---------------------------------------------------------------- admin X
set local role authenticated;
set local request.jwt.claims to '{"sub":"44444444-4444-4444-4444-444444444444","role":"authenticated"}';
select is(public.has_permission('dashboard.view'), true, 'admin has dashboard.view');
select lives_ok($$ update public.profiles set role = 'front_desk' where id = '11111111-1111-1111-1111-111111111111' $$, 'admin can change another user''s role');
select throws_ok($$ update public.profiles set role = 'manager' where id = '44444444-4444-4444-4444-444444444444' $$, '42501', null, 'admin cannot change own role');
select is((select count(*) from public.admin_audit_logs where entity_id = '11111111-1111-1111-1111-111111111111' and action = 'staff.role_changed')::int, 1, 'role change is audited');
reset role;
reset request.jwt.claims;
select is((select role::text from public.profiles where id = '11111111-1111-1111-1111-111111111111'), 'front_desk', 'role change applied');
select is((select actor_id from public.admin_audit_logs where entity_id = '11111111-1111-1111-1111-111111111111'), '44444444-4444-4444-4444-444444444444'::uuid, 'audit row names the actor');

-- ---------------------------------------------------------------- last admin
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at) values
  ('00000000-0000-0000-0000-000000000000','55555555-5555-5555-5555-555555555555','authenticated','authenticated','y@test.local','{"full_name":"Yamuna"}',now(),now());
update public.profiles set role = 'admin' where id = '55555555-5555-5555-5555-555555555555';

set local role authenticated;
set local request.jwt.claims to '{"sub":"44444444-4444-4444-4444-444444444444","role":"authenticated"}';
select lives_ok($$ update public.profiles set role = 'manager' where id = '55555555-5555-5555-5555-555555555555' $$, 'admin can demote another admin while one remains');
reset role;
reset request.jwt.claims;

select throws_ok($$ update public.profiles set role = 'manager' where id = '44444444-4444-4444-4444-444444444444' $$, 'P0001', 'cannot remove the last active admin', 'last admin cannot be demoted, even by the service role');
select throws_ok($$ update public.profiles set is_active = false where id = '44444444-4444-4444-4444-444444444444' $$, 'P0001', 'cannot remove the last active admin', 'last admin cannot be deactivated');

-- ---------------------------------------------------------------- service role (server code, admin script)
-- Checked as privileges: PL/pgSQL caches trigger plans per session, so a role switch mid-test
-- would not re-check schema access the way a fresh API connection does.
select ok(has_schema_privilege('service_role', 'private', 'usage'), 'service_role can use the private schema');
select ok(has_function_privilege('service_role', 'private.active_admin_count()', 'execute'), 'service_role can run the last-admin check');
select ok(has_function_privilege('authenticated', 'private.active_admin_count()', 'execute'), 'authenticated can run the last-admin check');
select ok(not has_schema_privilege('anon', 'private', 'usage'), 'anon cannot use the private schema');
set local role service_role;
select lives_ok($$ update public.profiles set role = 'manager' where id = '22222222-2222-2222-2222-222222222222' $$, 'service role can set a role');
select throws_ok($$ update public.profiles set role = 'manager' where id = '44444444-4444-4444-4444-444444444444' $$, 'P0001', 'cannot remove the last active admin', 'service role is also bound by the last-admin rule');
reset role;
reset request.jwt.claims;
select is((select role::text from public.profiles where id = '22222222-2222-2222-2222-222222222222'), 'manager', 'service role change applied');

-- ---------------------------------------------------------------- deactivation
update public.profiles set is_active = false where id = 'ffffffff-ffff-ffff-ffff-ffffffffffff';
select is((select count(*) from public.admin_audit_logs where entity_id = 'ffffffff-ffff-ffff-ffff-ffffffffffff' and action = 'staff.deactivated')::int, 1, 'deactivation is audited');
set local role authenticated;
set local request.jwt.claims to '{"sub":"ffffffff-ffff-ffff-ffff-ffffffffffff","role":"authenticated"}';
select is(public.has_permission('dashboard.view'), false, 'inactive staff have no permissions');
select is(public.get_my_permissions(), '{}'::text[], 'inactive staff permission list is empty');
reset role;
reset request.jwt.claims;

select * from finish();
rollback;
