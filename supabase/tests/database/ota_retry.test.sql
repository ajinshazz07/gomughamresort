-- Phase 6 Task 7: ota_retry puts a failed OTA event or sync row back in the queue (ota.sync).
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at) values
  ('00000000-0000-0000-0000-000000000000','ca000000-0000-0000-0000-00000000000b','authenticated','authenticated','rt-m@test.local','{"full_name":"Manager"}',now(),now()),
  ('00000000-0000-0000-0000-000000000000','ca000000-0000-0000-0000-00000000000f','authenticated','authenticated','rt-f@test.local','{"full_name":"Front"}',now(),now());
update public.profiles set role = 'manager'    where id = 'ca000000-0000-0000-0000-00000000000b';
update public.profiles set role = 'front_desk' where id = 'ca000000-0000-0000-0000-00000000000f';

insert into public.room_types (id, name, slug, max_adults, max_children, max_occupancy, active)
values ('aa000000-0000-0000-0000-000000000001', 'Rt T', 'pgtap-rt', 2, 1, 3, true);
insert into public.ota_connections (id, provider, name, property_external_id, secret_reference)
values ('fa000000-0000-0000-0000-000000000001', 'fake', 'Rt CM', 'PROP-RT', 'OTA_FAKE_SECRET');
insert into public.ota_events (id, connection_id, external_event_id, event_type, payload, processing_status, outcome) values
  ('fa000000-0000-0000-0000-0000000000e1', 'fa000000-0000-0000-0000-000000000001', 'EV-F', 'cancelled', '{}', 'failed', 'Reservation not found yet.'),
  ('fa000000-0000-0000-0000-0000000000e2', 'fa000000-0000-0000-0000-000000000001', 'EV-P', 'new', '{}', 'processed', 'Imported.');
insert into public.ota_sync_logs (id, connection_id, action, room_type_id, date_from, date_to, status, retry_count, next_attempt_at) values
  ('fa000000-0000-0000-0000-0000000000b1', 'fa000000-0000-0000-0000-000000000001', 'availability', 'aa000000-0000-0000-0000-000000000001',
   private.resort_today() + 1, private.resort_today() + 2, 'failed', 8, now() + interval '1 hour');

create function pg_temp.as_user(uid text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true) $$;
grant execute on function pg_temp.as_user(text) to authenticated;

set local role authenticated;
select pg_temp.as_user('ca000000-0000-0000-0000-00000000000f');
select throws_ok($$ select public.ota_retry('event', 'fa000000-0000-0000-0000-0000000000e1') $$, '42501', null, 'front desk cannot retry');

select pg_temp.as_user('ca000000-0000-0000-0000-00000000000b');
select is((select public.ota_retry('event', 'fa000000-0000-0000-0000-0000000000e1')), 'event', 'a manager retries a failed event');
select throws_ok($$ select public.ota_retry('event', 'fa000000-0000-0000-0000-0000000000e1') $$, '22023', 'Only a failed event can be retried.', 'it is no longer failed');
select throws_ok($$ select public.ota_retry('event', 'fa000000-0000-0000-0000-0000000000e2') $$, '22023', 'Only a failed event can be retried.', 'a processed event cannot be retried');
select throws_ok($$ select public.ota_retry('banana', 'fa000000-0000-0000-0000-0000000000e1') $$, '22023', 'Unknown retry kind.', 'an unknown kind is refused');
select is((select public.ota_retry('sync', 'fa000000-0000-0000-0000-0000000000b1')), 'sync', 'a manager retries a failed sync row');
select throws_ok($$ select public.ota_retry('sync', 'fa000000-0000-0000-0000-0000000000b1') $$, '22023', 'Only a failed sync can be retried.', 'a pending row cannot be retried');
reset role;

select is((select processing_status from public.ota_events where id = 'fa000000-0000-0000-0000-0000000000e1'), 'received', 'the event is back to received');
select is((select status || ' ' || retry_count || ' ' || (next_attempt_at <= now()) from public.ota_sync_logs where id = 'fa000000-0000-0000-0000-0000000000b1'), 'pending 0 true', 'the sync row is pending, with no retries used, and due now');

-- a newer pending row for the same room type exists: the retry merges into it
update public.ota_sync_logs set status = 'failed', retry_count = 8 where id = 'fa000000-0000-0000-0000-0000000000b1';
insert into public.ota_sync_logs (id, connection_id, action, room_type_id, date_from, date_to)
values ('fa000000-0000-0000-0000-0000000000b2', 'fa000000-0000-0000-0000-000000000001', 'availability', 'aa000000-0000-0000-0000-000000000001',
  private.resort_today() + 5, private.resort_today() + 6);
set local role authenticated;
select pg_temp.as_user('ca000000-0000-0000-0000-00000000000b');
select lives_ok($$ select public.ota_retry('sync', 'fa000000-0000-0000-0000-0000000000b1') $$, 'retrying while a newer pending row exists does not clash');
reset role;
select is((select count(*) from public.ota_sync_logs where connection_id = 'fa000000-0000-0000-0000-000000000001')::int, 1, 'the failed row folds into the pending one');
select is((select date_from || ' ' || date_to from public.ota_sync_logs where id = 'fa000000-0000-0000-0000-0000000000b2'),
  (private.resort_today() + 1) || ' ' || (private.resort_today() + 6), 'which now covers both ranges');

select * from finish();
rollback;
