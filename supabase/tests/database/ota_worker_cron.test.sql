-- Phase 6 Task 6: the pg_cron job that kicks the OTA worker through pg_net and Vault.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

create temp table queued_before as select count(*)::int as n from net.http_request_queue;
select ok(exists (select 1 from pg_extension where extname = 'pg_net'), 'pg_net is installed');
select is((select schedule from cron.job where jobname = 'ota-sync-worker'), '* * * * *', 'the worker is kicked every minute');
select is((select command from cron.job where jobname = 'ota-sync-worker'), 'select private.kick_ota_worker()', 'by private.kick_ota_worker()');
select lives_ok($$ select private.kick_ota_worker() $$, 'with no Vault secrets it does nothing and does not fail');
select is((select count(*) from net.http_request_queue)::int, (select n from queued_before), 'and sends no request');

set local role authenticated;
select throws_ok($$ select private.kick_ota_worker() $$, '42501', null, 'staff cannot call it');
reset role;

select * from finish();
rollback;
