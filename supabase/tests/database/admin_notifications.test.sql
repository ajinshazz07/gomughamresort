-- Admin notifications: one notice per guest or payment event, none for staff actions, read by permission.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- ---------------------------------------------------------------- setup (as postgres)
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at) values
  ('00000000-0000-0000-0000-000000000000','c9000000-0000-0000-0000-00000000000e','authenticated','authenticated','nt-e@test.local','{"full_name":"Editor"}',now(),now()),
  ('00000000-0000-0000-0000-000000000000','c9000000-0000-0000-0000-00000000000f','authenticated','authenticated','nt-f@test.local','{"full_name":"Front"}',now(),now());
update public.profiles set role = 'editor'     where id = 'c9000000-0000-0000-0000-00000000000e';
update public.profiles set role = 'front_desk' where id = 'c9000000-0000-0000-0000-00000000000f';
delete from public.admin_notifications;

insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at) values
  ('00000000-0000-0000-0000-000000000000','c9000000-0000-0000-0000-000000000001','authenticated','authenticated','nt-1@test.local','{"full_name":"Guest One"}',now(),now());
select results_eq($$ select kind, permission, link from public.admin_notifications $$,
  $$ values ('guest_registered', 'guests.view', '/admin/guests') $$, 'a new guest account is noticed');
delete from public.admin_notifications;

insert into public.room_types (id, name, slug, max_adults, max_children, max_occupancy, active)
values ('a9000000-0000-0000-0000-000000000001', 'Note T', 'pgtap-note', 2, 1, 3, true);
insert into public.rate_plans (id, room_type_id, name)
values ('e9000000-0000-0000-0000-000000000001', 'a9000000-0000-0000-0000-000000000001', 'Room only N');

create function pg_temp.bk(p_id text, p_status public.booking_status) returns void language sql as $$
  insert into public.bookings (id, reference, customer_id, source_id, status, room_type_id, rate_plan_id, room_type_name, rate_plan_name, meal_plan,
    check_in, check_out, adults, children, rooms_count, subtotal_minor, tax_minor, total_minor)
  values (('b9000000-0000-0000-0000-' || lpad(p_id, 12, '0'))::uuid, 'KR-N' || lpad(p_id, 5, '0'), 'c9000000-0000-0000-0000-000000000001',
    (select id from public.booking_sources where code = 'direct'), p_status, 'a9000000-0000-0000-0000-000000000001',
    'e9000000-0000-0000-0000-000000000001', 'Note T', 'Room only N', 'room_only',
    private.resort_today() + 20, private.resort_today() + 21, 2, 0, 1, 650000, 32500, 682500) $$;
create function pg_temp.move(p_id text, p_status public.booking_status, p_uid text default null) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', case when p_uid is null then '' else json_build_object('sub', p_uid, 'role', 'authenticated')::text end, true);
  update public.bookings set status = p_status where id = ('b9000000-0000-0000-0000-' || lpad(p_id, 12, '0'))::uuid;
  perform set_config('request.jwt.claims', '', true);
end $$;
create function pg_temp.kinds() returns text language sql as $$
  select coalesce(string_agg(kind, ',' order by id), '') from public.admin_notifications $$;

-- ---------------------------------------------------------------- bookings
select pg_temp.bk('1', 'hold'), pg_temp.bk('2', 'pending_payment'), pg_temp.bk('3', 'pending_payment'), pg_temp.bk('4', 'pending_payment');
select is(pg_temp.kinds(), '', 'unfinished bookings are not noticed');
select pg_temp.move('1', 'expired');
select pg_temp.move('2', 'confirmed', 'c9000000-0000-0000-0000-00000000000f');
select is(pg_temp.kinds(), '', 'expiry and staff confirmation are not noticed');
select pg_temp.move('3', 'confirmed');
select pg_temp.move('4', 'cancelled', 'c9000000-0000-0000-0000-000000000001');
select is(pg_temp.kinds(), 'booking_confirmed,booking_cancelled', 'payment confirmation and guest cancellation are noticed');
select results_eq($$ select title, link from public.admin_notifications order by id limit 1 $$,
  $$ values ('Booking KR-N00003 confirmed, ₹6,825', '/admin/bookings/KR-N00003') $$, 'reference and amount, with a link');
delete from public.admin_notifications;

-- ---------------------------------------------------------------- payments and refunds
insert into public.payments (id, booking_id, provider, provider_order_id, amount_minor) values
  ('d9000000-0000-0000-0000-000000000001', 'b9000000-0000-0000-0000-000000000003', 'fake', 'order_note_1', 682500),
  ('d9000000-0000-0000-0000-000000000002', 'b9000000-0000-0000-0000-000000000001', 'fake', 'order_note_2', 682500);
update public.payments set failure_reason = 'Card declined' where id = 'd9000000-0000-0000-0000-000000000001';
update public.payments set failure_reason = 'Card declined' where id = 'd9000000-0000-0000-0000-000000000001';
select is(pg_temp.kinds(), 'payment_failed', 'a failed payment is noticed once');
update public.payments set status = 'paid', review_reason = 'late_payment' where id = 'd9000000-0000-0000-0000-000000000002';
select is(pg_temp.kinds(), 'payment_failed,payment_attention', 'a late payment is noticed');
insert into public.refunds (id, payment_id, amount_minor, reason) values
  ('f9000000-0000-0000-0000-000000000001', 'd9000000-0000-0000-0000-000000000002', 1000, 'Guest asked');
update public.refunds set status = 'processed' where id = 'f9000000-0000-0000-0000-000000000001';
select is(pg_temp.kinds(), 'payment_failed,payment_attention,refund_processed', 'a processed refund is noticed');
delete from public.admin_notifications;

-- ---------------------------------------------------------------- enquiries
insert into public.enquiries (name, phone, message) values ('Asha', '9847000000', 'Is breakfast served?');
select results_eq($$ select kind, permission, title from public.admin_notifications $$,
  $$ values ('enquiry', 'enquiries.view', 'New enquiry') $$, 'an enquiry is noticed, without personal details');

-- ---------------------------------------------------------------- a broken notice never blocks the event
alter table public.admin_notifications add constraint pgtap_break check (false) not valid;
select lives_ok($$ insert into public.enquiries (name, phone, message) values ('Ben', '9847000001', 'Hello') $$,
  'the enquiry is still saved when the notice cannot be');
alter table public.admin_notifications drop constraint pgtap_break;

-- ---------------------------------------------------------------- access
create function pg_temp.visible(p_uid text) returns bigint language plpgsql as $$
declare n bigint;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.admin_notifications;
  reset role;
  return n;
end $$;
select is(pg_temp.visible('c9000000-0000-0000-0000-00000000000f'), 1::bigint, 'front desk sees it');
select is(pg_temp.visible('c9000000-0000-0000-0000-00000000000e'), 0::bigint, 'an editor does not');
select is(pg_temp.visible('c9000000-0000-0000-0000-000000000001'), 0::bigint, 'a guest does not');
select ok(not has_table_privilege('authenticated', 'public.admin_notifications', 'insert'), 'nobody writes notices through the API');

select * from finish();
rollback;
