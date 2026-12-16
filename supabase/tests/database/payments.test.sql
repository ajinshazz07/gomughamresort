-- Phase 5: payment tables and access rules (roles-and-permissions.md §5: payments, refunds, payment_events).
-- Nobody but service_role writes these tables; the functions that do arrive in the next migration.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- ---------------------------------------------------------------- setup (as postgres)
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at) values
  ('00000000-0000-0000-0000-000000000000','c5000000-0000-0000-0000-00000000000e','authenticated','authenticated','pay-e@test.local','{"full_name":"Editor"}',now(),now()),
  ('00000000-0000-0000-0000-000000000000','c5000000-0000-0000-0000-00000000000f','authenticated','authenticated','pay-f@test.local','{"full_name":"Front"}',now(),now()),
  ('00000000-0000-0000-0000-000000000000','c5000000-0000-0000-0000-000000000001','authenticated','authenticated','pay-1@test.local','{"full_name":"Guest One"}',now(),now()),
  ('00000000-0000-0000-0000-000000000000','c5000000-0000-0000-0000-000000000002','authenticated','authenticated','pay-2@test.local','{"full_name":"Guest Two"}',now(),now());
update public.profiles set role = 'editor'     where id = 'c5000000-0000-0000-0000-00000000000e';
update public.profiles set role = 'front_desk' where id = 'c5000000-0000-0000-0000-00000000000f';

insert into public.room_types (id, name, slug, max_adults, max_children, max_occupancy, active)
values ('a5000000-0000-0000-0000-000000000001', 'Pay T', 'pgtap-pay', 2, 1, 3, true);
insert into public.rate_plans (id, room_type_id, name)
values ('e5000000-0000-0000-0000-000000000001', 'a5000000-0000-0000-0000-000000000001', 'Room only P');

create function pg_temp.bk(p_id text, p_owner uuid) returns uuid language plpgsql as $$
declare b uuid := ('b5000000-0000-0000-0000-' || lpad(p_id, 12, '0'))::uuid;
begin
  insert into public.bookings (id, reference, customer_id, source_id, status, room_type_id, rate_plan_id, room_type_name, rate_plan_name, meal_plan,
    check_in, check_out, adults, children, rooms_count, subtotal_minor, tax_minor, total_minor)
  values (b, 'KR-P' || lpad(p_id, 5, '0'), p_owner, (select id from public.booking_sources where code = 'direct'), 'pending_payment',
    'a5000000-0000-0000-0000-000000000001', 'e5000000-0000-0000-0000-000000000001', 'Pay T', 'Room only P', 'room_only',
    private.resort_today() + 20, private.resort_today() + 21, 2, 0, 1, 650000, 32500, 682500);
  return b;
end $$;
select pg_temp.bk('1', 'c5000000-0000-0000-0000-000000000001');
select pg_temp.bk('2', 'c5000000-0000-0000-0000-000000000002');

insert into public.payments (id, booking_id, provider, provider_order_id, amount_minor, status, created_at, updated_at) values
  ('d5000000-0000-0000-0000-000000000001', 'b5000000-0000-0000-0000-000000000001', 'fake', 'order_pgtap_1', 682500, 'paid', now() - interval '1 day', now() - interval '1 day'),
  ('d5000000-0000-0000-0000-000000000002', 'b5000000-0000-0000-0000-000000000002', 'fake', 'order_pgtap_2', 682500, 'created', now() - interval '1 day', now() - interval '1 day');
insert into public.refunds (id, payment_id, amount_minor, reason) values
  ('f5000000-0000-0000-0000-000000000001', 'd5000000-0000-0000-0000-000000000001', 1000, 'Guest asked'),
  ('f5000000-0000-0000-0000-000000000002', 'd5000000-0000-0000-0000-000000000002', 1000, 'Other guest');
insert into public.payment_events (event_id, event_type, payment_id, outcome)
values ('evt_pgtap_1', 'payment.captured', 'd5000000-0000-0000-0000-000000000001', 'confirmed');

-- ---------------------------------------------------------------- structure
select has_type('public', 'payment_status', 'payment_status type exists');
select is(enum_range(null::public.payment_status)::text[], array['created','paid','failed'], 'payment_status labels, in order');
select is(enum_range(null::public.refund_status)::text[], array['pending','processed','failed'], 'refund_status labels, in order');
select ok((select relrowsecurity from pg_class where oid = 'public.payments'::regclass), 'RLS on payments');
select ok((select relrowsecurity from pg_class where oid = 'public.refunds'::regclass), 'RLS on refunds');
select ok((select relrowsecurity from pg_class where oid = 'public.payment_events'::regclass), 'RLS on payment_events');

-- ---------------------------------------------------------------- constraints (as postgres)
select throws_ok($$ insert into public.payments (booking_id, provider, provider_order_id, amount_minor)
  values ('b5000000-0000-0000-0000-000000000002', 'fake', 'order_pgtap_x', 100) $$,
  '23505', null, 'a second open (created) payment for one booking is refused');
select throws_ok($$ insert into public.payments (booking_id, provider, provider_order_id, amount_minor, status)
  values ('b5000000-0000-0000-0000-000000000001', 'fake', 'order_pgtap_y', 0, 'failed') $$,
  '23514', null, 'an amount of 0 is refused');
select throws_ok($$ insert into public.payments (booking_id, provider, provider_order_id, amount_minor, currency, status)
  values ('b5000000-0000-0000-0000-000000000001', 'fake', 'order_pgtap_z', 100, 'USD', 'failed') $$,
  '23514', null, 'currency USD is refused');
select lives_ok($$ insert into public.payments (booking_id, provider, provider_order_id, amount_minor, status)
  values ('b5000000-0000-0000-0000-000000000002', 'fake', 'order_pgtap_w', 100, 'failed') $$,
  'a failed payment does not count as an open order');
select throws_ok($$ insert into public.payments (booking_id, provider, provider_order_id, amount_minor, status)
  values ('b5000000-0000-0000-0000-000000000001', 'stripe', 'order_pgtap_v', 100, 'failed') $$,
  '23514', null, 'unknown provider is refused');
select throws_ok($$ update public.payments set review_reason = 'other' where id = 'd5000000-0000-0000-0000-000000000001' $$,
  '23514', null, 'unknown review reason is refused');
select throws_ok($$ insert into public.refunds (payment_id, amount_minor, reason)
  values ('d5000000-0000-0000-0000-000000000001', 0, 'Zero refund') $$,
  '23514', null, 'a refund of 0 is refused');
select throws_ok($$ insert into public.refunds (payment_id, amount_minor, reason)
  values ('d5000000-0000-0000-0000-000000000001', 100, 'ab') $$,
  '23514', null, 'a refund reason under 3 characters is refused');
select lives_ok($$ update public.payments set method = 'upi' where id = 'd5000000-0000-0000-0000-000000000001' $$, 'payments update works for postgres');
select ok((select updated_at > created_at from public.payments where id = 'd5000000-0000-0000-0000-000000000001'), 'set_updated_at trigger runs on payments');

-- ---------------------------------------------------------------- customers see only their own
set local role authenticated;
set local request.jwt.claims to '{"sub":"c5000000-0000-0000-0000-000000000001","role":"authenticated"}';
select is((select count(*) from public.payments)::int, 1, 'guest one sees only their own payment');
select is((select provider_order_id from public.payments), 'order_pgtap_1', '... and it is the right one');
select is((select count(*) from public.refunds)::int, 1, 'guest one sees only the refund of their own payment');
select is((select count(*) from public.payment_events)::int, 0, 'customers never see payment_events');
select throws_ok($$ insert into public.payments (booking_id, provider, provider_order_id, amount_minor)
  values ('b5000000-0000-0000-0000-000000000001', 'fake', 'order_hack', 100) $$, '42501', null, 'customers cannot insert payments');
select throws_ok($$ update public.payments set status = 'paid' $$, '42501', null, 'customers cannot update payments');
select throws_ok($$ delete from public.payments $$, '42501', null, 'customers cannot delete payments');
select throws_ok($$ insert into public.refunds (payment_id, amount_minor, reason)
  values ('d5000000-0000-0000-0000-000000000001', 100, 'Hack refund') $$, '42501', null, 'customers cannot insert refunds');
select throws_ok($$ update public.refunds set amount_minor = 1 $$, '42501', null, 'customers cannot update refunds');
select throws_ok($$ delete from public.refunds $$, '42501', null, 'customers cannot delete refunds');
select throws_ok($$ insert into public.payment_events (event_id, event_type, outcome) values ('evt_hack', 'x', 'y') $$,
  '42501', null, 'customers cannot insert payment_events');
select throws_ok($$ update public.payment_events set outcome = 'z' $$, '42501', null, 'customers cannot update payment_events');
select throws_ok($$ delete from public.payment_events $$, '42501', null, 'customers cannot delete payment_events');

-- ---------------------------------------------------------------- staff
set local request.jwt.claims to '{"sub":"c5000000-0000-0000-0000-00000000000f","role":"authenticated"}';
select is((select count(*) from public.payments where booking_id::text like 'b5000000-%')::int, 3, 'front desk (payments.view) sees all payments');
select is((select count(*) from public.refunds where payment_id::text like 'd5000000-%')::int, 2, 'front desk sees all refunds');
select is((select count(*) from public.payment_events where event_id = 'evt_pgtap_1')::int, 1, 'front desk sees payment_events');
select throws_ok($$ insert into public.payments (booking_id, provider, provider_order_id, amount_minor)
  values ('b5000000-0000-0000-0000-000000000001', 'fake', 'order_hack2', 100) $$, '42501', null, 'staff cannot insert payments directly');
select throws_ok($$ update public.payments set status = 'failed' $$, '42501', null, 'staff cannot update payments directly');
select throws_ok($$ delete from public.refunds $$, '42501', null, 'staff cannot delete refunds directly');
select throws_ok($$ insert into public.payment_events (event_id, event_type, outcome) values ('evt_hack2', 'x', 'y') $$,
  '42501', null, 'staff cannot insert payment_events directly');

set local request.jwt.claims to '{"sub":"c5000000-0000-0000-0000-00000000000e","role":"authenticated"}';
select is((select count(*) from public.payments)::int, 0, 'an editor sees no payments');
select is((select count(*) from public.refunds)::int, 0, 'an editor sees no refunds');
select is((select count(*) from public.payment_events)::int, 0, 'an editor sees no payment_events');

-- ---------------------------------------------------------------- anon
reset role;
reset request.jwt.claims;
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select throws_ok($$ select count(*) from public.payments $$, '42501', null, 'anon cannot read payments');
select throws_ok($$ select count(*) from public.refunds $$, '42501', null, 'anon cannot read refunds');
select throws_ok($$ select count(*) from public.payment_events $$, '42501', null, 'anon cannot read payment_events');
reset role;
reset request.jwt.claims;

select * from finish();
rollback;
