-- Phase 5: payment functions. Confirm exactly once, late payments, mismatches, retries, refunds (Review Focus 1–5).
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- ---------------------------------------------------------------- setup (as postgres)
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at) values
  ('00000000-0000-0000-0000-000000000000','c6000000-0000-0000-0000-000000000001','authenticated','authenticated','pf-1@test.local','{"full_name":"Guest One"}',now(),now()),
  ('00000000-0000-0000-0000-000000000000','c6000000-0000-0000-0000-000000000002','authenticated','authenticated','pf-2@test.local','{"full_name":"Guest Two"}',now(),now()),
  ('00000000-0000-0000-0000-000000000000','c6000000-0000-0000-0000-000000000003','authenticated','authenticated','pf-3@test.local','{"full_name":"Guest Three"}',now(),now()),
  ('00000000-0000-0000-0000-000000000000','c6000000-0000-0000-0000-00000000000f','authenticated','authenticated','pf-f@test.local','{"full_name":"Front"}',now(),now()),
  ('00000000-0000-0000-0000-000000000000','c6000000-0000-0000-0000-00000000000b','authenticated','authenticated','pf-m@test.local','{"full_name":"Manager"}',now(),now());
update public.profiles set role = 'front_desk' where id = 'c6000000-0000-0000-0000-00000000000f';
update public.profiles set role = 'manager'    where id = 'c6000000-0000-0000-0000-00000000000b';

-- one physical room, ₹6,500 a night: two nights + 5% GST = ₹13,650
insert into public.room_types (id, name, slug, max_adults, max_children, max_occupancy, active)
values ('a6000000-0000-0000-0000-000000000001', 'PayFlow T', 'pgtap-payflow', 2, 1, 3, true);
insert into public.rooms (room_type_id, room_number) values ('a6000000-0000-0000-0000-000000000001', 'P1');
insert into public.rate_plans (id, room_type_id, name)
values ('e6000000-0000-0000-0000-000000000001', 'a6000000-0000-0000-0000-000000000001', 'Room only PF');
insert into public.daily_rates (rate_plan_id, stay_date, price_minor)
select 'e6000000-0000-0000-0000-000000000001', private.resort_today() + g, 650000 from generate_series(0, 60) g;

create temp table h (k text primary key, id uuid, total bigint);
grant all on h to authenticated;
create temp table r (k text primary key, id uuid);
grant all on r to authenticated;
create function pg_temp.as_user(uid text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true) $$;
grant execute on function pg_temp.as_user(text) to authenticated;
-- A guest's booking on nights day..day+2, with details entered (pending_payment) unless p_details is false.
create function pg_temp.book(p_key text, p_guest int, p_day int, p_details boolean default true) returns void language plpgsql as $$
declare
  d1 date := private.resort_today() + p_day;
begin
  perform pg_temp.as_user('c6000000-0000-0000-0000-00000000000' || p_guest);
  set local role authenticated;
  insert into h select p_key, booking_id, total_minor
    from public.create_booking_hold('e6000000-0000-0000-0000-000000000001', d1, d1 + 2, 2, 0, 1);
  if p_details then
    perform public.complete_booking((select id from h where k = p_key), 'Guest', 'guest@example.test', '+91 98470 11111', '');
  end if;
  reset role;
end $$;
create function pg_temp.b(key text) returns uuid language sql stable as $$ select id from h where k = key $$;
create function pg_temp.p(key text) returns public.payments language sql stable as $$
  select * from public.payments where booking_id = (select id from h where k = key) $$;
create function pg_temp.status(key text) returns text language sql stable as $$
  select status::text from public.bookings where id = (select id from h where k = key) $$;
create function pg_temp.hold_expires(key text) returns timestamptz language sql stable as $$
  select expires_at from public.inventory_holds where booking_id = (select id from h where k = key) $$;
create function pg_temp.left_on(n int) returns int language sql stable as $$
  select coalesce((select rooms_left from public.search_availability(private.resort_today() + n, private.resort_today() + n + 1, 2, 0, 1)
                   where room_type_id = 'a6000000-0000-0000-0000-000000000001'), 0) $$;
create function pg_temp.refund(key text) returns uuid language sql stable as $$ select id from r where k = key $$;
grant execute on function pg_temp.refund(text) to authenticated;
grant execute on function pg_temp.b(text), pg_temp.p(text) to authenticated;

select pg_temp.book('a', 1, 10);
select pg_temp.book('b', 1, 13);
select pg_temp.book('h', 1, 16, false);
select pg_temp.book('c', 2, 19);
select pg_temp.book('d', 2, 22);
select pg_temp.book('e', 2, 25);
select pg_temp.book('f', 3, 28);
select pg_temp.book('g', 3, 31);
select pg_temp.book('k', 3, 34);

-- ---------------------------------------------------------------- changed Phase 4: complete_booking
select is(pg_temp.status('a'), 'pending_payment', 'fixture: booking a waits for payment');
select is(pg_temp.hold_expires('a'), now() + interval '30 minutes', 'complete_booking keeps the rooms for 30 minutes (PAYMENT_MINUTES)');
select is((select total from h where k = 'a'), 1365000::bigint, 'fixture: ₹13,650 to pay');

-- ---------------------------------------------------------------- order
update public.inventory_holds set expires_at = now() + interval '2 minutes' where booking_id = pg_temp.b('a');
select lives_ok($$ select public.record_payment_order(pg_temp.b('a'), 'fake', 'order_pf_a', 1365000) $$, 'an order is recorded');
select is((select provider_order_id || '|' || status || '|' || amount_minor || '|' || currency || '|' || provider from pg_temp.p('a')),
  'order_pf_a|created|1365000|INR|fake', 'the created payment is stored');
select ok(pg_temp.hold_expires('a') >= now() + interval '14 minutes', 'opening the payment keeps the rooms at least 15 minutes (CHECKOUT_MINUTES)');
select throws_ok($$ select public.record_payment_order(pg_temp.b('a'), 'fake', 'order_pf_a2', 1365000) $$,
  'KR002', 'A payment is already open for this booking.', 'a second order is refused');
select throws_ok($$ select public.record_payment_order(pg_temp.b('b'), 'fake', 'order_pf_b', 1364999) $$,
  'KR004', 'This payment doesn''t match the booking.', 'the wrong amount is refused');
select is((select count(*) from public.payments where booking_id = pg_temp.b('b'))::int, 0, '... and nothing is stored');
select throws_ok($$ select public.record_payment_order(pg_temp.b('h'), 'fake', 'order_pf_h', 1365000) $$,
  'KR002', 'This booking can''t be paid now.', 'a booking still on hold (details not entered) can''t be paid');
select is((select provider_order_id || '|' || amount_minor from public.open_payment_order(pg_temp.b('a'))), 'order_pf_a|1365000',
  'open_payment_order returns the open order');
select is((select count(*) from public.open_payment_order(pg_temp.b('b')))::int, 0, 'open_payment_order returns nothing when no order is open');
-- F2: an open order is offered only while the booking can still be paid.
select public.record_payment_order(pg_temp.b('b'), 'fake', 'order_pf_b', 1365000);
select is((select provider_order_id from public.open_payment_order(pg_temp.b('b'))), 'order_pf_b', 'open_payment_order: a payable booking gets its order');
update public.inventory_holds set expires_at = now() - interval '1 minute' where booking_id = pg_temp.b('b');
select is((select count(*) from public.open_payment_order(pg_temp.b('b')))::int, 0, 'open_payment_order: nothing once the hold has run out');
update public.inventory_holds set expires_at = now() + interval '10 minutes' where booking_id = pg_temp.b('b');
update public.bookings set status = 'cancelled' where id = pg_temp.b('b');
select is((select count(*) from public.open_payment_order(pg_temp.b('b')))::int, 0, 'open_payment_order: nothing for a cancelled booking');

-- ---------------------------------------------------------------- RF#1: confirm exactly once
select is(public.record_payment_captured('order_pf_a', 'pay_pf_a', 1365000, 'INR', 'upi'), 'confirmed', 'the first capture confirms');
select is(pg_temp.status('a'), 'confirmed', 'booking a is confirmed');
select ok((select status = 'paid' and provider_payment_id = 'pay_pf_a' and method = 'upi' and verified_at is not null and review_reason is null
           from pg_temp.p('a')), 'the payment is paid, verified, with its method');
create temp table first_confirm as select confirmed_at from public.bookings where id = pg_temp.b('a');
select is((select release_reason from public.inventory_holds where booking_id = pg_temp.b('a')), 'converted', 'the hold is converted');
select is(public.record_payment_captured('order_pf_a', 'pay_pf_a', 1365000, 'INR', 'upi'), 'already_confirmed', 'the same capture again: already confirmed');
select is((select confirmed_at from public.bookings where id = pg_temp.b('a')), (select confirmed_at from first_confirm), 'confirmed_at is set once');
select is(pg_temp.left_on(10), 0, 'the confirmed booking keeps the room');

-- ---------------------------------------------------------------- RF#2: paid after the hold ran out, expiry job not run yet
select public.record_payment_order(pg_temp.b('c'), 'fake', 'order_pf_c', 1365000);
update public.inventory_holds set expires_at = now() - interval '1 minute' where booking_id = pg_temp.b('c');
select is(public.record_payment_captured('order_pf_c', 'pay_pf_c', 1365000, 'INR', 'card'), 'late', 'a capture after the hold ran out is late');
select is(pg_temp.status('c'), 'pending_payment', 'the booking is not confirmed (left for the expiry job)');
select ok((select status = 'paid' and review_reason = 'late_payment' from pg_temp.p('c')), 'the payment is paid and flagged late_payment');
select is(public.record_payment_captured('order_pf_c', 'pay_pf_c', 1365000, 'INR', 'card'), 'late', 'F1: the same late capture again is still late');
-- F3: a double payment on a late payment keeps late_payment, records the second payment and needs attention again.
update public.payments set reviewed_at = now() where provider_order_id = 'order_pf_c';
select is(public.record_payment_captured('order_pf_c', 'pay_pf_c2', 1365000, 'INR', 'card'), 'mismatch', 'a second payment on a late payment is a mismatch');
select ok((select review_reason = 'late_payment' and reviewed_at is null and provider_payment_id = 'pay_pf_c' from pg_temp.p('c')),
  'F3: review_reason late_payment is kept, and it needs attention again');
select is((select failure_reason from pg_temp.p('c')), 'Second payment pay_pf_c2 for 1365000 INR', 'F3: the second payment is recorded');
select is(public.record_payment_captured('order_pf_c', 'pay_pf_c2', 1365000, 'INR', 'card'), 'mismatch', 'the second payment again: mismatch');
select is((select failure_reason from pg_temp.p('c')), 'Second payment pay_pf_c2 for 1365000 INR', '... and it is recorded once');

-- ---------------------------------------------------------------- RF#2: paid after the booking expired
select public.record_payment_order(pg_temp.b('d'), 'fake', 'order_pf_d', 1365000);
update public.inventory_holds set expires_at = now() - interval '1 minute' where booking_id = pg_temp.b('d');
select ok(private.expire_holds() >= 2, 'the expiry job runs');
select is(pg_temp.status('d'), 'expired', 'booking d expired');
select is(public.record_payment_captured('order_pf_d', 'pay_pf_d', 1365000, 'INR', 'card'), 'late', 'a capture after expiry is late');
select is(pg_temp.status('d'), 'expired', 'the booking stays expired');
select ok((select status = 'paid' and review_reason = 'late_payment' and reviewed_at is null from pg_temp.p('d')),
  'the payment is paid and needs attention: late_payment');
select is(pg_temp.left_on(22), 1, 'the room stays free for others');

-- ---------------------------------------------------------------- RF#3: wrong amount, currency, order, payment id
select public.record_payment_order(pg_temp.b('e'), 'fake', 'order_pf_e', 1365000);
select is(public.record_payment_captured('order_pf_e', 'pay_pf_e', 1364999, 'INR', 'card'), 'mismatch', '1 paisa less is a mismatch');
select is(pg_temp.status('e'), 'pending_payment', 'the booking still waits for payment');
select ok((select status = 'paid' and review_reason = 'amount_mismatch' from pg_temp.p('e')), 'the payment is flagged amount_mismatch');
select is((select failure_reason from pg_temp.p('e')), 'Paid 1364999 INR, expected 1365000 INR (pay_pf_e)', 'F3: what was actually paid is recorded');
select is(public.record_payment_captured('order_pf_e', 'pay_pf_e', 1364999, 'INR', 'card'), 'mismatch', 'F1: the same mismatched capture again is still a mismatch');
select is((select failure_reason from pg_temp.p('e')), 'Paid 1364999 INR, expected 1365000 INR (pay_pf_e)', '... and nothing changes');
select public.record_payment_order(pg_temp.b('f'), 'fake', 'order_pf_f', 1365000);
select is(public.record_payment_captured('order_pf_f', 'pay_pf_f', 1365000, 'USD', 'card'), 'mismatch', 'currency USD is a mismatch');
select is(pg_temp.status('f'), 'pending_payment', 'the USD booking is not confirmed');
select ok((select review_reason = 'amount_mismatch' from pg_temp.p('f')), 'the USD payment is flagged');
select is((select failure_reason from pg_temp.p('f')), 'Paid 1365000 USD, expected 1365000 INR (pay_pf_f)', 'F3: the currency actually paid is recorded');
select throws_ok($$ select public.record_payment_captured('order_pf_unknown', 'pay_pf_x', 1365000, 'INR', 'card') $$,
  'KR004', 'This payment doesn''t match the booking.', 'an unknown order is refused');
-- A second, different payment id on an order that is already paid: stored as a flag (a raised error would roll it back).
select is(public.record_payment_captured('order_pf_a', 'pay_pf_a_other', 1365000, 'INR', 'upi'), 'mismatch',
  'a second, different payment on a paid order is a mismatch');
select is((select failure_reason from pg_temp.p('a')), 'Second payment pay_pf_a_other for 1365000 INR', 'F3: the second payment id and amount are recorded');
select ok((select provider_payment_id = 'pay_pf_a' and review_reason = 'amount_mismatch' from pg_temp.p('a')),
  'the paid payment keeps its id and is flagged for staff to refund the extra');
select is(pg_temp.status('a'), 'confirmed', 'the booking stays confirmed');

-- ---------------------------------------------------------------- RF#5: failed, retried with the same order
select public.record_payment_order(pg_temp.b('g'), 'fake', 'order_pf_g', 1365000);
create temp table g_expires as select pg_temp.hold_expires('g') as at;
select lives_ok($$ select public.record_payment_failed('order_pf_g', 'pay_pf_g1', 'Card declined by the bank') $$, 'a failed payment is recorded');
select ok((select status = 'created' and failure_reason = 'Card declined by the bank' from pg_temp.p('g')), 'the payment stays created, with the reason');
select is((select provider_order_id from public.open_payment_order(pg_temp.b('g'))), 'order_pf_g', 'the same order is reused');
select throws_ok($$ select public.record_payment_order(pg_temp.b('g'), 'fake', 'order_pf_g2', 1365000) $$,
  'KR002', 'A payment is already open for this booking.', 'no second order on a retry');
select is(pg_temp.hold_expires('g'), (select at from g_expires), 'no second window extension');
select is(public.record_payment_captured('order_pf_g', 'pay_pf_g2', 1365000, 'INR', 'netbanking'), 'confirmed', 'the retry confirms');
select is(pg_temp.status('g'), 'confirmed', 'booking g is confirmed');
select lives_ok($$ select public.record_payment_failed('order_pf_a', 'pay_pf_a_late_fail', 'Too late') $$, 'a failure on a paid order does nothing');
select ok((select status = 'paid' and failure_reason = 'Second payment pay_pf_a_other for 1365000 INR' from pg_temp.p('a')), '... the paid payment is unchanged');
select throws_ok($$ select public.record_payment_failed('order_pf_unknown', 'pay_pf_y', 'x') $$, 'KR004', null, 'a failure on an unknown order is refused');

-- ---------------------------------------------------------------- RF#4: refunds (payment a, ₹13,650)
set local role authenticated;
select pg_temp.as_user('c6000000-0000-0000-0000-00000000000b');
insert into r select 'r1', public.request_refund((pg_temp.p('a')).id, 1000000, 'Guest cancelled');
select ok(pg_temp.refund('r1') is not null, 'manager refunds ₹10,000');
select throws_ok($$ select public.request_refund((pg_temp.p('a')).id, 400000, 'Second refund') $$,
  'KR005', 'That''s more than is left to refund.', 'then ₹4,000 is more than is left');
insert into r select 'r2', public.request_refund((pg_temp.p('a')).id, 365000, 'The rest');
select ok(pg_temp.refund('r2') is not null, 'then ₹3,650 succeeds');
select throws_ok($$ select public.request_refund((pg_temp.p('a')).id, 1, 'One paisa') $$,
  'KR005', 'That''s more than is left to refund.', 'nothing is left');
select throws_ok($$ select public.request_refund((pg_temp.p('a')).id, 100, '') $$, '22023', null, 'a reason of "" is refused');
select throws_ok($$ select public.request_refund((pg_temp.p('a')).id, 0, 'Zero') $$, '22023', null, 'an amount of 0 is refused');
select throws_ok($$ select public.request_refund('00000000-0000-0000-0000-000000000000', 100, 'Unknown') $$, '22023', null, 'an unknown payment is refused');
reset role;
select is((select status::text || '|' || created_by from public.refunds where id = pg_temp.refund('r1')),
  'pending|c6000000-0000-0000-0000-00000000000b', 'the refund is pending and records who asked');

select is(public.record_refund_result(pg_temp.refund('r1'), 'rfnd_pf_1', 'failed', 'Bank account closed'), false, 'a failed result returns false');
select ok((select status = 'failed' and failure_reason = 'Bank account closed' and processed_at is null from public.refunds where id = pg_temp.refund('r1')),
  'the refund is failed, with the reason');
set local role authenticated;
select pg_temp.as_user('c6000000-0000-0000-0000-00000000000b');
insert into r select 'r3', public.request_refund((pg_temp.p('a')).id, 1000000, 'Try again');
select ok(pg_temp.refund('r3') is not null, 'after the failure, ₹10,000 can be refunded again');
select pg_temp.as_user('c6000000-0000-0000-0000-00000000000f');
select throws_ok($$ select public.request_refund((pg_temp.p('a')).id, 100, 'Front desk') $$, '42501', null, 'front desk (no refunds.create) can''t refund');
select pg_temp.as_user('c6000000-0000-0000-0000-000000000001');
select throws_ok($$ select public.request_refund((pg_temp.p('a')).id, 100, 'Myself') $$, '42501', null, 'a guest can''t refund');
reset role;
select throws_ok($$ select public.request_refund((pg_temp.p('g')).id, 100, 'No session') $$, '42501', null, 'without a staff session it is refused');

select is(public.record_refund_result(pg_temp.refund('r2'), 'rfnd_pf_2', 'processed', null), true, 'the first processed result returns true');
select ok((select status = 'processed' and provider_refund_id = 'rfnd_pf_2' and processed_at is not null from public.refunds where id = pg_temp.refund('r2')),
  'the refund is processed with its provider id and time');
select is(public.record_refund_result(pg_temp.refund('r2'), 'rfnd_pf_2', 'processed', null), false, 'the same processed result again returns false');
select is(public.record_refund_result(pg_temp.refund('r2'), 'rfnd_pf_2', 'pending', null), false, 'a pending result on a processed refund returns false');
select is(public.record_refund_result(pg_temp.refund('r2'), 'rfnd_pf_2', 'failed', 'x'), false, 'a failed result on a processed refund returns false');
select is((select status::text from public.refunds where id = pg_temp.refund('r2')), 'processed', 'a processed refund never goes back');
select is(public.record_refund_result(pg_temp.refund('r3'), 'rfnd_pf_3', 'pending', null), false, 'a pending result returns false');
select is((select status::text || '|' || provider_refund_id from public.refunds where id = pg_temp.refund('r3')), 'pending|rfnd_pf_3', '... and stores the provider id');
select throws_ok($$ select public.record_refund_result('00000000-0000-0000-0000-000000000000', 'rfnd_x', 'processed', null) $$,
  '22023', null, 'an unknown refund is refused');

-- ---------------------------------------------------------------- mark_payment_reviewed
set local role authenticated;
select pg_temp.as_user('c6000000-0000-0000-0000-00000000000f');
select throws_ok($$ select public.mark_payment_reviewed((pg_temp.p('d')).id) $$, '42501', null, 'front desk can''t mark a payment checked');
select pg_temp.as_user('c6000000-0000-0000-0000-00000000000b');
select lives_ok($$ select public.mark_payment_reviewed((pg_temp.p('d')).id) $$, 'a manager marks the late payment checked');
reset role;
select ok((select reviewed_at is not null and review_reason = 'late_payment' from pg_temp.p('d')), 'reviewed_at is set; the reason is kept');

-- ---------------------------------------------------------------- changed Phase 4: confirm_booking needs a note
set local role authenticated;
select pg_temp.as_user('c6000000-0000-0000-0000-00000000000f');
select throws_ok($$ select public.confirm_booking(pg_temp.b('k'), '') $$, '22023', 'Say how this booking was paid.', 'confirming with no note is refused');
select throws_ok($$ select public.confirm_booking(pg_temp.b('k'), '  ab  ') $$, '22023', 'Say how this booking was paid.', 'a 2-character note is refused');
select lives_ok($$ select public.confirm_booking(pg_temp.b('k'), 'Paid by bank transfer') $$, 'confirming with a note works');
reset role;
select is((select status::text || '|' || staff_note from public.bookings where id = pg_temp.b('k')), 'confirmed|Paid by bank transfer', 'confirmed with the note');

-- ---------------------------------------------------------------- RLS policies: columns qualified, same rules
select ok((select qual like '%payments.booking_id%' from pg_policies where tablename = 'payments' and policyname = 'payments_select'),
  'payments_select names payments.booking_id');
select ok((select qual like '%refunds.payment_id%' from pg_policies where tablename = 'refunds' and policyname = 'refunds_select'),
  'refunds_select names refunds.payment_id');
set local role authenticated;
select pg_temp.as_user('c6000000-0000-0000-0000-000000000001');
select is((select count(*) from public.payments)::int, 2, 'guest one sees only their own payments (a and b)');
select is((select count(*) from public.refunds)::int, 3, 'guest one sees the refunds of their own payment');
select pg_temp.as_user('c6000000-0000-0000-0000-000000000002');
select is((select count(*) from public.refunds)::int, 0, 'guest two sees none of them');
reset role;

-- ---------------------------------------------------------------- access
create temp table fns (sig text, staff boolean);
insert into fns values
  ('public.record_payment_order(uuid,text,text,bigint)', false),
  ('public.open_payment_order(uuid)', false),
  ('public.record_payment_captured(text,text,bigint,text,text)', false),
  ('public.record_payment_failed(text,text,text)', false),
  ('public.request_refund(uuid,bigint,text)', true),
  ('public.record_refund_result(uuid,text,public.refund_status,text)', false),
  ('public.mark_payment_reviewed(uuid)', true);
select is((select count(*) from fns where has_function_privilege('anon', sig, 'execute'))::int, 0, 'anon can execute none of the payment functions');
select is((select string_agg(sig, ',' order by sig) from fns where has_function_privilege('authenticated', sig, 'execute')),
  'public.mark_payment_reviewed(uuid),public.request_refund(uuid,bigint,text)', 'authenticated can execute only request_refund and mark_payment_reviewed');
select is((select count(*) from fns where has_function_privilege('service_role', sig, 'execute'))::int, 7, 'service_role can execute all of them');
select ok(has_function_privilege('authenticated', 'public.confirm_booking(uuid,text)', 'execute')
          and not has_function_privilege('anon', 'public.confirm_booking(uuid,text)', 'execute'), 'confirm_booking keeps its grants');
select ok(has_function_privilege('authenticated', 'public.complete_booking(uuid,text,text,text,text)', 'execute')
          and not has_function_privilege('anon', 'public.complete_booking(uuid,text,text,text,text)', 'execute'), 'complete_booking keeps its grants');
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select throws_ok($$ select public.record_payment_captured('order_pf_a', 'pay_pf_a', 1365000, 'INR', 'upi') $$, '42501', null, 'anon can''t record a capture');
reset role;
set local role authenticated;
select pg_temp.as_user('c6000000-0000-0000-0000-000000000001');
select throws_ok($$ select public.record_payment_captured('order_pf_a', 'pay_pf_a', 1365000, 'INR', 'upi') $$, '42501', null, 'a guest can''t record a capture');
select throws_ok($$ select public.record_payment_order(pg_temp.b('b'), 'fake', 'order_hack', 1365000) $$, '42501', null, 'a guest can''t record an order');
reset role;

select * from finish();
rollback;
