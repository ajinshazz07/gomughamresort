-- Phase 6: staff retry of a failed OTA event or sync row (needs ota.sync).
-- An event goes back to 'received'; the server then re-applies it with ota_apply_reservation.
-- A sync row goes back to 'pending', due now, with its retries reset. If a newer pending row already exists for
-- the same connection, action and room type or plan, the failed row's dates fold into it (one pending row each).

create function public.ota_retry(p_kind text, p_id uuid)
returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  r public.ota_sync_logs;
begin
  if not public.has_permission('ota.sync') then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;

  if p_kind = 'event' then
    update public.ota_events e set processing_status = 'received' where e.id = p_id and e.processing_status = 'failed';
    if not found then
      raise exception 'Only a failed event can be retried.' using errcode = '22023';
    end if;
  elsif p_kind = 'sync' then
    select * into r from public.ota_sync_logs l where l.id = p_id and l.status = 'failed' for update;
    if r.id is null then
      raise exception 'Only a failed sync can be retried.' using errcode = '22023';
    end if;
    update public.ota_sync_logs l
    set date_from = least(l.date_from, r.date_from), date_to = greatest(l.date_to, r.date_to), next_attempt_at = now()
    where l.status = 'pending' and l.connection_id = r.connection_id and l.action = r.action and l.room_type_id = r.room_type_id
      and coalesce(l.rate_plan_id, '00000000-0000-0000-0000-000000000000'::uuid) = coalesce(r.rate_plan_id, '00000000-0000-0000-0000-000000000000'::uuid);
    if found then
      delete from public.ota_sync_logs l where l.id = r.id;
    else
      update public.ota_sync_logs l set status = 'pending', retry_count = 0, next_attempt_at = now() where l.id = r.id;
    end if;
  else
    raise exception 'Unknown retry kind.' using errcode = '22023';
  end if;
  return p_kind;
end;
$$;

revoke execute on function public.ota_retry(text, uuid) from public, anon;
grant execute on function public.ota_retry(text, uuid) to authenticated, service_role;
