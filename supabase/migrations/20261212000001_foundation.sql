-- Phase 1 foundation: roles, permissions, profiles, resorts, audit log.
-- Source of truth: docs/architecture/roles-and-permissions.md (§2 roles, §3 matrix, §4 objects, §5 table access).

-- Functions here are not exposed through the API.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- ============================================================ roles
create type public.app_role as enum ('customer', 'front_desk', 'editor', 'manager', 'admin');

-- ============================================================ tables
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text check (char_length(full_name) <= 100),
  phone text check (char_length(phone) <= 20),
  role public.app_role not null default 'customer',
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.permissions (
  code text primary key,
  description text not null
);

create table public.role_permissions (
  role public.app_role not null,
  permission text not null references public.permissions (code) on delete cascade,
  primary key (role, permission)
);

create table public.resorts (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  address text,
  timezone text not null default 'Asia/Kolkata',
  currency char(3) not null default 'INR',
  phone text,
  email text,
  created_at timestamptz not null default now()
);

create table public.admin_audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles (id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index admin_audit_logs_entity_idx on public.admin_audit_logs (entity_type, entity_id);
create index admin_audit_logs_created_at_idx on public.admin_audit_logs (created_at desc);

-- ============================================================ permission catalogue (§3)
insert into public.permissions (code, description) values
  ('dashboard.view',   'Open the admin panel and dashboard'),
  ('cms.view',         'See draft and published pages and content'),
  ('cms.edit',         'Create and edit drafts of pages and content'),
  ('cms.publish',      'Publish and unpublish content'),
  ('media.manage',     'Upload, replace and delete media'),
  ('rooms.view',       'See room types and physical rooms'),
  ('rooms.manage',     'Create and edit room types and physical rooms'),
  ('rooms.status',     'Set a physical room''s status'),
  ('rates.view',       'See rate plans and daily rates'),
  ('rates.manage',     'Edit rate plans, daily rates, min stay, CTA and stop-sell'),
  ('inventory.view',   'See the inventory calendar'),
  ('inventory.manage', 'Change total rooms, out of order and manual adjustments'),
  ('bookings.view',    'See all bookings'),
  ('bookings.create',  'Create walk-in and phone bookings'),
  ('bookings.update',  'Edit guest details, assign rooms, check in and out'),
  ('bookings.cancel',  'Cancel a booking'),
  ('guests.view',      'See guest and customer details'),
  ('guests.manage',    'Edit guest details'),
  ('payments.view',    'See payments and refunds'),
  ('refunds.create',   'Start a refund'),
  ('ota.view',         'See OTA connections, mappings, events and sync logs'),
  ('ota.sync',         'Retry or trigger an OTA sync manually'),
  ('ota.manage',       'Create and edit OTA connections and mappings'),
  ('reports.view',     'See revenue and occupancy reports'),
  ('settings.view',    'See site settings'),
  ('settings.manage',  'Change site settings'),
  ('staff.manage',     'Create staff, change roles, deactivate'),
  ('audit.view',       'Read the admin audit log');

insert into public.role_permissions (role, permission)
select 'admin', code from public.permissions;

insert into public.role_permissions (role, permission)
select 'manager', code from public.permissions
where code not in ('ota.manage', 'settings.manage', 'staff.manage');

insert into public.role_permissions (role, permission) values
  ('front_desk', 'dashboard.view'),
  ('front_desk', 'rooms.view'),
  ('front_desk', 'rooms.status'),
  ('front_desk', 'rates.view'),
  ('front_desk', 'inventory.view'),
  ('front_desk', 'bookings.view'),
  ('front_desk', 'bookings.create'),
  ('front_desk', 'bookings.update'),
  ('front_desk', 'guests.view'),
  ('front_desk', 'guests.manage'),
  ('front_desk', 'payments.view'),
  ('editor', 'dashboard.view'),
  ('editor', 'cms.view'),
  ('editor', 'cms.edit'),
  ('editor', 'cms.publish'),
  ('editor', 'media.manage'),
  ('editor', 'rooms.view');

-- ============================================================ permission functions (§4)
create function public.current_app_role()
returns public.app_role
language sql stable security definer set search_path = ''
as $$
  select p.role from public.profiles p where p.id = auth.uid();
$$;

create function public.has_permission(p text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles pr
    join public.role_permissions rp on rp.role = pr.role
    where pr.id = auth.uid() and pr.is_active and rp.permission = p
  );
$$;

create function public.is_admin_panel_user()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select public.has_permission('dashboard.view');
$$;

create function public.get_my_permissions()
returns text[]
language sql stable security definer set search_path = ''
as $$
  select coalesce(array_agg(rp.permission order by rp.permission), '{}'::text[])
  from public.profiles pr
  join public.role_permissions rp on rp.role = pr.role
  where pr.id = auth.uid() and pr.is_active;
$$;

revoke execute on function public.current_app_role(), public.has_permission(text),
  public.is_admin_panel_user(), public.get_my_permissions() from public, anon;
grant execute on function public.current_app_role(), public.has_permission(text),
  public.is_admin_panel_user(), public.get_my_permissions() to authenticated;

create function private.active_admin_count()
returns integer
language sql stable security definer set search_path = ''
as $$
  select count(*)::int from public.profiles where role = 'admin' and is_active;
$$;
-- The role guard trigger runs as the caller (authenticated users, or service_role from server code).
grant usage on schema private to authenticated, service_role;
revoke execute on function private.active_admin_count() from public, anon;
grant execute on function private.active_admin_count() to authenticated, service_role;

-- ============================================================ triggers (§4)

-- New auth user -> customer profile. Role in metadata is ignored on purpose.
create function private.handle_new_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, phone)
  values (
    new.id,
    left(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), 100),
    left(nullif(trim(new.raw_user_meta_data ->> 'phone'), ''), 20)
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- Guards role / is_active changes. SECURITY INVOKER on purpose: current_user is the real caller
-- (postgres / service_role for trusted server code, authenticated for API users).
-- Trusted only when no user is signed in: a SECURITY DEFINER function runs as postgres, but its
-- signed-in caller still has auth.uid(), so it cannot bypass these checks.
create function private.protect_profile_role()
returns trigger
language plpgsql set search_path = ''
as $$
declare
  trusted boolean := auth.uid() is null and current_user in ('postgres', 'service_role', 'supabase_admin');
begin
  if new.role is not distinct from old.role and new.is_active is not distinct from old.is_active then
    return new;
  end if;

  if not trusted then
    if not public.has_permission('staff.manage') then
      raise exception 'not allowed to change role or active status' using errcode = '42501';
    end if;
    if old.id = auth.uid() then
      raise exception 'you cannot change your own role or active status' using errcode = '42501';
    end if;
  end if;

  if old.role = 'admin' and old.is_active
     and (new.role <> 'admin' or not new.is_active)
     and private.active_admin_count() <= 1 then
    raise exception 'cannot remove the last active admin' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

create trigger protect_profile_role
  before update of role, is_active on public.profiles
  for each row execute function private.protect_profile_role();

create function private.audit_role_change()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  act text;
begin
  if new.role is distinct from old.role then
    act := 'staff.role_changed';
  elsif new.is_active is distinct from old.is_active then
    act := case when new.is_active then 'staff.reactivated' else 'staff.deactivated' end;
  else
    return new;
  end if;

  insert into public.admin_audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (
    auth.uid(), act, 'profile', new.id::text,
    jsonb_build_object('old_role', old.role, 'new_role', new.role,
                       'old_is_active', old.is_active, 'new_is_active', new.is_active)
  );
  return new;
end;
$$;

create trigger audit_role_change
  after update of role, is_active on public.profiles
  for each row execute function private.audit_role_change();

-- ============================================================ grants
revoke all on public.profiles, public.permissions, public.role_permissions,
  public.resorts, public.admin_audit_logs from anon, authenticated;

grant select on public.profiles to authenticated;
grant update (full_name, phone, role, is_active) on public.profiles to authenticated;
grant select on public.permissions, public.role_permissions to authenticated;
grant select on public.resorts to anon, authenticated;
grant insert, update, delete on public.resorts to authenticated;
grant select on public.admin_audit_logs to authenticated;

-- ============================================================ RLS (§5, Phase 1 rows)
alter table public.profiles enable row level security;
alter table public.permissions enable row level security;
alter table public.role_permissions enable row level security;
alter table public.resorts enable row level security;
alter table public.admin_audit_logs enable row level security;

create policy profiles_select on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or (select public.has_permission('guests.view')));

create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy profiles_update_staff on public.profiles
  for update to authenticated
  using ((select public.has_permission('staff.manage')))
  with check ((select public.has_permission('staff.manage')));

create policy permissions_select on public.permissions
  for select to authenticated
  using ((select public.has_permission('dashboard.view')));

create policy role_permissions_select on public.role_permissions
  for select to authenticated
  using ((select public.has_permission('dashboard.view')));

create policy resorts_select on public.resorts
  for select to anon, authenticated
  using (true);

create policy resorts_insert on public.resorts
  for insert to authenticated
  with check ((select public.has_permission('settings.manage')));

create policy resorts_update on public.resorts
  for update to authenticated
  using ((select public.has_permission('settings.manage')))
  with check ((select public.has_permission('settings.manage')));

create policy resorts_delete on public.resorts
  for delete to authenticated
  using ((select public.has_permission('settings.manage')));

create policy admin_audit_logs_select on public.admin_audit_logs
  for select to authenticated
  using ((select public.has_permission('audit.view')));
