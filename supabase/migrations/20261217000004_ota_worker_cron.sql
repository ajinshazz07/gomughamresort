-- Phase 6: a pg_cron job calls the Next.js worker route every minute through pg_net.
-- The worker URL and secret live in Supabase Vault (names `ota_worker_url` and `ota_worker_secret`), never in
-- this file. With either one missing (local development, tests, a project not yet connected) it does nothing.
--   select vault.create_secret('https://your-site.example/api/ota/worker', 'ota_worker_url');
--   select vault.create_secret('<the same value as OTA_WORKER_SECRET>', 'ota_worker_secret');

create extension if not exists pg_net;

create function private.kick_ota_worker()
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_url text;
  v_secret text;
begin
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'ota_worker_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'ota_worker_secret';
  if v_url is null or v_secret is null then
    return;
  end if;
  perform net.http_post(
    url := v_url,
    body := '{}'::jsonb,
    headers := jsonb_build_object('content-type', 'application/json', 'x-ota-worker-secret', v_secret),
    timeout_milliseconds := 20000);
end;
$$;

revoke execute on function private.kick_ota_worker() from public, anon, authenticated;

select cron.schedule('ota-sync-worker', '* * * * *', 'select private.kick_ota_worker()');
