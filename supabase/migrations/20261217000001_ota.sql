-- Phase 6: OTA channel manager tables, booking columns and access rules.
-- Access rules: docs/architecture/roles-and-permissions.md §5 (Phase 6 rows). Only the service role writes events,
-- sync logs and the OTA columns on bookings; connections and mappings are written by `ota.manage` through RLS.

create table public.ota_connections (
  id uuid primary key default gen_random_uuid(),
  provider text not null check (provider ~ '^[a-z][a-z0-9_]{1,30}$'),
  name text not null check (char_length(name) between 1 and 80),
  property_external_id text not null check (char_length(property_external_id) between 1 and 100),
  status text not null default 'active' check (status in ('active', 'paused')),
  -- the NAME of a server environment variable; the secret itself is never stored
  secret_reference text not null check (secret_reference ~ '^OTA_[A-Z0-9_]{1,60}$'),
  last_sync_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider, property_external_id)
);

create table public.ota_mappings (
  id uuid primary key default gen_random_uuid(),
  connection_id uuid not null references public.ota_connections (id) on delete cascade,
  room_type_id uuid not null references public.room_types (id),
  rate_plan_id uuid not null references public.rate_plans (id),
  external_room_id text not null check (char_length(external_room_id) between 1 and 100),
  external_rate_id text not null check (char_length(external_rate_id) between 1 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (connection_id, rate_plan_id),
  unique (connection_id, external_room_id, external_rate_id)
);
create index ota_mappings_room_type_idx on public.ota_mappings (room_type_id);

-- A mapping's rate plan must belong to its room type.
create function private.check_ota_mapping()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.rate_plans rp where rp.id = new.rate_plan_id and rp.room_type_id = new.room_type_id) then
    raise exception 'Rate plan does not belong to this room type.';
  end if;
  return new;
end;
$$;
create trigger check_ota_mapping before insert or update on public.ota_mappings
  for each row execute function private.check_ota_mapping();

create table public.ota_events (
  id uuid primary key default gen_random_uuid(),
  connection_id uuid not null references public.ota_connections (id) on delete cascade,
  external_event_id text not null check (char_length(external_event_id) between 1 and 200),
  event_type text not null,
  payload jsonb not null,
  processing_status text not null default 'received' check (processing_status in ('received', 'processed', 'ignored', 'failed')),
  outcome text check (char_length(outcome) <= 200),
  attempts int not null default 0,
  booking_id uuid references public.bookings (id) on delete set null,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  unique (connection_id, external_event_id)
);
create index ota_events_failed_idx on public.ota_events (processing_status) where processing_status = 'failed';
create index ota_events_booking_idx on public.ota_events (booking_id) where booking_id is not null;

create table public.ota_sync_logs (
  id uuid primary key default gen_random_uuid(),
  connection_id uuid not null references public.ota_connections (id) on delete cascade,
  action text not null check (action in ('availability', 'rates')),
  room_type_id uuid not null references public.room_types (id),
  rate_plan_id uuid references public.rate_plans (id),
  date_from date not null,
  date_to date not null check (date_to >= date_from),
  status text not null default 'pending' check (status in ('pending', 'sending', 'sent', 'failed')),
  retry_count int not null default 0,
  next_attempt_at timestamptz not null default now(),
  request_summary jsonb,
  response_summary text check (char_length(response_summary) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index ota_sync_logs_queue_idx on public.ota_sync_logs (status, next_attempt_at);

create trigger set_updated_at before update on public.ota_connections for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.ota_mappings for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.ota_sync_logs for each row execute function private.set_updated_at();

-- ============================================================ bookings: OTA columns
alter table public.bookings
  add column ota_connection_id uuid references public.ota_connections (id),
  add column external_reservation_id text check (char_length(external_reservation_id) <= 200),
  add column ota_payment_model text check (ota_payment_model in ('ota_collect', 'pay_at_property')),
  add column ota_last_event_at timestamptz,
  add column overbooked boolean not null default false,
  add constraint bookings_ota_columns_together check (
    (ota_connection_id is null and external_reservation_id is null and ota_payment_model is null)
    or (ota_connection_id is not null and external_reservation_id is not null and ota_payment_model is not null)),
  add constraint bookings_ota_reservation_unique unique (ota_connection_id, external_reservation_id);

insert into public.booking_sources (code, name) values ('ota_other', 'Other OTA');

-- ============================================================ grants
revoke all on public.ota_connections, public.ota_mappings, public.ota_events, public.ota_sync_logs
  from public, anon, authenticated;
-- secret_reference is left out of the column list: a column revoke does nothing once the table is granted.
grant select (id, provider, name, property_external_id, status, last_sync_at, created_at, updated_at)
  on public.ota_connections to authenticated;
grant insert, update, delete on public.ota_connections to authenticated;
grant select, insert, update, delete on public.ota_mappings to authenticated;
grant select on public.ota_events, public.ota_sync_logs to authenticated;
grant all on public.ota_connections, public.ota_mappings, public.ota_events, public.ota_sync_logs to service_role;

-- ============================================================ RLS
alter table public.ota_connections enable row level security;
alter table public.ota_mappings enable row level security;
alter table public.ota_events enable row level security;
alter table public.ota_sync_logs enable row level security;

create policy ota_connections_select on public.ota_connections for select to authenticated
  using ((select public.has_permission('ota.view')));
create policy ota_connections_insert on public.ota_connections for insert to authenticated
  with check ((select public.has_permission('ota.manage')));
create policy ota_connections_update on public.ota_connections for update to authenticated
  using ((select public.has_permission('ota.manage'))) with check ((select public.has_permission('ota.manage')));
create policy ota_connections_delete on public.ota_connections for delete to authenticated
  using ((select public.has_permission('ota.manage')));

create policy ota_mappings_select on public.ota_mappings for select to authenticated
  using ((select public.has_permission('ota.view')));
create policy ota_mappings_insert on public.ota_mappings for insert to authenticated
  with check ((select public.has_permission('ota.manage')));
create policy ota_mappings_update on public.ota_mappings for update to authenticated
  using ((select public.has_permission('ota.manage'))) with check ((select public.has_permission('ota.manage')));
create policy ota_mappings_delete on public.ota_mappings for delete to authenticated
  using ((select public.has_permission('ota.manage')));

create policy ota_events_select on public.ota_events for select to authenticated
  using ((select public.has_permission('ota.view')));
create policy ota_sync_logs_select on public.ota_sync_logs for select to authenticated
  using ((select public.has_permission('ota.view')));
