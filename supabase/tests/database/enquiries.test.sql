-- Contact-form enquiries: guests cannot touch the table; staff see and handle them by permission.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at) values
  ('00000000-0000-0000-0000-000000000000','c8000000-0000-0000-0000-00000000000e','authenticated','authenticated','en-e@test.local','{"full_name":"Editor"}',now(),now()),
  ('00000000-0000-0000-0000-000000000000','c8000000-0000-0000-0000-00000000000f','authenticated','authenticated','en-f@test.local','{"full_name":"Front"}',now(),now()),
  ('00000000-0000-0000-0000-000000000000','c8000000-0000-0000-0000-00000000000c','authenticated','authenticated','en-c@test.local','{"full_name":"Guest"}',now(),now());
update public.profiles set role = 'editor'     where id = 'c8000000-0000-0000-0000-00000000000e';
update public.profiles set role = 'front_desk' where id = 'c8000000-0000-0000-0000-00000000000f';

insert into public.enquiries (id, name, phone, email, message)
values ('a8000000-0000-0000-0000-000000000001', 'Asha', '+91 98765 43210', 'asha@example.com', 'Do you have a cottage free in March?');

create function pg_temp.as_user(uid text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true) $$;
grant execute on function pg_temp.as_user(text) to authenticated;

select ok((select relrowsecurity from pg_class where oid = 'public.enquiries'::regclass), 'RLS on enquiries');
select is((select count(*) from public.role_permissions where permission in ('enquiries.view', 'enquiries.manage'))::int, 6, 'admin, manager and front desk hold both enquiry permissions');

-- anonymous visitors: nothing
set local role anon;
select throws_ok($$ select * from public.enquiries $$, '42501', null, 'anon cannot read enquiries');
select throws_ok($$ insert into public.enquiries (name, phone, message) values ('Bot', '1234567', 'spam') $$, '42501', null, 'anon cannot insert directly');

-- a signed-in customer: nothing
set local role authenticated;
select pg_temp.as_user('c8000000-0000-0000-0000-00000000000c');
select is((select count(*) from public.enquiries)::int, 0, 'customer sees no enquiries');
select throws_ok($$ insert into public.enquiries (name, phone, message) values ('Me', '1234567', 'hi') $$, '42501', null, 'customer cannot insert directly');

-- editor: no enquiry permissions
select pg_temp.as_user('c8000000-0000-0000-0000-00000000000e');
select is((select count(*) from public.enquiries)::int, 0, 'editor sees no enquiries');

-- front desk: can read and mark handled, but only the status columns
select pg_temp.as_user('c8000000-0000-0000-0000-00000000000f');
select is((select count(*) from public.enquiries where id = 'a8000000-0000-0000-0000-000000000001')::int, 1, 'front desk sees the enquiry');
select lives_ok($$ update public.enquiries set status = 'handled', handled_by = 'c8000000-0000-0000-0000-00000000000f', handled_at = now() where id = 'a8000000-0000-0000-0000-000000000001' $$, 'front desk can mark it handled');
select is((select status from public.enquiries where id = 'a8000000-0000-0000-0000-000000000001'), 'handled', 'status changed');
select throws_ok($$ update public.enquiries set message = 'edited' where id = 'a8000000-0000-0000-0000-000000000001' $$, '42501', null, 'staff cannot edit the guest''s message');
select throws_ok($$ delete from public.enquiries where id = 'a8000000-0000-0000-0000-000000000001' $$, '42501', null, 'staff cannot delete enquiries');
select throws_ok($$ update public.enquiries set status = 'done' where id = 'a8000000-0000-0000-0000-000000000001' $$, '23514', null, 'status must be new or handled');

select * from finish();
rollback;
