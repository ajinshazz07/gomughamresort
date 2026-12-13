-- Phase 2: public website CMS — pages, sections, media library, facilities, site settings, media bucket.
-- Access rules: docs/architecture/roles-and-permissions.md §5 (Phase 2 rows) and §6.

-- ============================================================ helpers
create function private.set_updated_at()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Same trust rule as protect_profile_role: server roles with no signed-in user.
-- SECURITY INVOKER so current_user is the real caller.
create function private.is_trusted_caller()
returns boolean
language sql stable set search_path = ''
as $$
  select auth.uid() is null and current_user in ('postgres', 'service_role', 'supabase_admin');
$$;
revoke execute on function private.is_trusted_caller() from public, anon;
grant execute on function private.is_trusted_caller() to authenticated, service_role;

-- ============================================================ tables
create table public.media_library (
  id uuid primary key default gen_random_uuid(),
  storage_bucket text not null default 'media',
  storage_path text not null unique,
  file_name text not null check (char_length(file_name) between 1 and 255),
  mime_type text not null check (mime_type in ('image/jpeg', 'image/png', 'image/webp', 'image/avif')),
  size_bytes integer not null check (size_bytes between 1 and 5242880),
  width integer check (width between 1 and 20000),
  height integer check (height between 1 and 20000),
  alt_text text not null default '' check (char_length(alt_text) <= 250),
  uploaded_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.cms_pages (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 120),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 60),
  status text not null default 'draft' check (status in ('draft', 'published')),
  seo_title text check (char_length(seo_title) <= 70),
  seo_description text check (char_length(seo_description) <= 160),
  canonical_url text check (canonical_url ~ '^https://'),
  og_image_id uuid references public.media_library (id) on delete set null,
  no_index boolean not null default false,
  show_in_nav boolean not null default false,
  nav_order integer not null default 0 check (nav_order between 0 and 99),
  published_content jsonb,
  published_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint cms_pages_published_has_content
    check ((status = 'published') = (published_content is not null and published_at is not null))
);

create table public.cms_sections (
  id uuid primary key default gen_random_uuid(),
  page_id uuid not null references public.cms_pages (id) on delete cascade,
  section_type text not null check (section_type in ('hero', 'text', 'image', 'gallery', 'faq', 'cta', 'facilities')),
  content_json jsonb not null default '{}'::jsonb,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index cms_sections_page_order_idx on public.cms_sections (page_id, sort_order);

create table public.facilities (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  description text not null default '' check (char_length(description) <= 500),
  icon text not null default 'sparkles' check (char_length(icon) <= 40),
  image_id uuid references public.media_library (id) on delete set null,
  sort_order integer not null default 0,
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.site_settings (
  setting_key text primary key,
  setting_value text not null default '' check (char_length(setting_value) <= 500),
  is_public boolean not null default true,
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);

insert into public.site_settings (setting_key, setting_value) values
  ('resort_name', 'Kovalam Resort'),
  ('tagline', ''),
  ('phone', ''),
  ('whatsapp', ''),
  ('email', ''),
  ('address', ''),
  ('check_in_time', '14:00'),
  ('check_out_time', '11:00'),
  ('google_maps_url', ''),
  ('instagram_url', ''),
  ('facebook_url', '');

-- ============================================================ triggers
create trigger set_updated_at before update on public.media_library for each row execute function private.set_updated_at();
-- cms_pages: publishing stamps published_at with the same database time as updated_at,
-- so "has unpublished changes" is simply updated_at > published_at.
create function private.cms_pages_set_timestamps()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    new.updated_at := now();
  end if;
  if new.published_at is not null and (tg_op = 'INSERT' or new.published_at is distinct from old.published_at) then
    new.published_at := new.updated_at;
  end if;
  return new;
end;
$$;
create trigger set_timestamps before insert or update on public.cms_pages for each row execute function private.cms_pages_set_timestamps();
create trigger set_updated_at before update on public.cms_sections for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.facilities for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.site_settings for each row execute function private.set_updated_at();

-- Publishing needs cms.publish (editing drafts only needs cms.edit).
create function private.guard_cms_publish()
returns trigger
language plpgsql set search_path = ''
as $$
declare
  changes_publication boolean;
begin
  if tg_op = 'INSERT' then
    changes_publication := new.status = 'published' or new.published_content is not null or new.published_at is not null;
  else
    changes_publication := new.status is distinct from old.status
      or new.published_content is distinct from old.published_content
      or new.published_at is distinct from old.published_at;
  end if;

  if changes_publication and not private.is_trusted_caller() and not public.has_permission('cms.publish') then
    raise exception 'publishing needs the cms.publish permission' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger guard_cms_publish
  before insert or update on public.cms_pages
  for each row execute function private.guard_cms_publish();

create function private.guard_facility_publish()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if ((tg_op = 'INSERT' and new.is_published) or (tg_op = 'UPDATE' and new.is_published is distinct from old.is_published))
     and not private.is_trusted_caller() and not public.has_permission('cms.publish') then
    raise exception 'publishing needs the cms.publish permission' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger guard_facility_publish
  before insert or update on public.facilities
  for each row execute function private.guard_facility_publish();

-- ============================================================ media usage
-- Where a media item is used. SECURITY INVOKER: callers see only what their RLS allows
-- (every role with media.manage also has cms.view).
create function public.media_usage(p_media_id uuid)
returns table (kind text, label text)
language sql stable set search_path = ''
as $$
  select 'page', p.title from public.cms_pages p
  where p.og_image_id = p_media_id or p.published_content::text like '%' || p_media_id::text || '%'
  union
  select 'section', p.title from public.cms_sections s join public.cms_pages p on p.id = s.page_id
  where s.content_json::text like '%' || p_media_id::text || '%'
  union
  select 'facility', f.name from public.facilities f where f.image_id = p_media_id
  union
  select 'setting', st.setting_key from public.site_settings st where st.setting_value = p_media_id::text;
$$;
revoke execute on function public.media_usage(uuid) from public, anon;
grant execute on function public.media_usage(uuid) to authenticated, service_role;

-- ============================================================ grants
revoke all on public.media_library, public.cms_pages, public.cms_sections, public.facilities, public.site_settings
  from anon, authenticated;

-- Anon reads only the frozen snapshot (menu settings included), never draft columns.
grant select (slug, published_content, published_at) on public.cms_pages to anon;
grant select, insert, update, delete on public.cms_pages to authenticated;
grant select, insert, update, delete on public.cms_sections to authenticated;
grant select on public.media_library to anon;
grant select, insert, update, delete on public.media_library to authenticated;
grant select on public.facilities to anon;
grant select, insert, update, delete on public.facilities to authenticated;
grant select on public.site_settings to anon, authenticated;
grant update (setting_value, updated_by) on public.site_settings to authenticated;

-- ============================================================ RLS
alter table public.media_library enable row level security;
alter table public.cms_pages enable row level security;
alter table public.cms_sections enable row level security;
alter table public.facilities enable row level security;
alter table public.site_settings enable row level security;

-- cms_pages
create policy cms_pages_select_anon on public.cms_pages
  for select to anon using (status = 'published');
create policy cms_pages_select on public.cms_pages
  for select to authenticated using ((select public.has_permission('cms.view')));
create policy cms_pages_insert on public.cms_pages
  for insert to authenticated with check ((select public.has_permission('cms.edit')));
create policy cms_pages_update on public.cms_pages
  for update to authenticated
  using ((select public.has_permission('cms.edit')))
  with check ((select public.has_permission('cms.edit')));
create policy cms_pages_delete on public.cms_pages
  for delete to authenticated using (status = 'draft' and (select public.has_permission('cms.publish')));

-- cms_sections (draft content, never public)
create policy cms_sections_select on public.cms_sections
  for select to authenticated using ((select public.has_permission('cms.view')));
create policy cms_sections_insert on public.cms_sections
  for insert to authenticated with check ((select public.has_permission('cms.edit')));
create policy cms_sections_update on public.cms_sections
  for update to authenticated
  using ((select public.has_permission('cms.edit')))
  with check ((select public.has_permission('cms.edit')));
create policy cms_sections_delete on public.cms_sections
  for delete to authenticated using ((select public.has_permission('cms.edit')));

-- media_library
create policy media_library_select on public.media_library
  for select to anon, authenticated using (true);
create policy media_library_insert on public.media_library
  for insert to authenticated with check ((select public.has_permission('media.manage')));
create policy media_library_update on public.media_library
  for update to authenticated
  using ((select public.has_permission('media.manage')))
  with check ((select public.has_permission('media.manage')));
create policy media_library_delete on public.media_library
  for delete to authenticated using ((select public.has_permission('media.manage')));

-- facilities
create policy facilities_select_anon on public.facilities
  for select to anon using (is_published);
create policy facilities_select on public.facilities
  for select to authenticated using (is_published or (select public.has_permission('cms.view')));
create policy facilities_insert on public.facilities
  for insert to authenticated with check ((select public.has_permission('cms.edit')));
create policy facilities_update on public.facilities
  for update to authenticated
  using ((select public.has_permission('cms.edit')))
  with check ((select public.has_permission('cms.edit')));
create policy facilities_delete on public.facilities
  for delete to authenticated using ((select public.has_permission('cms.edit')));

-- site_settings
create policy site_settings_select_anon on public.site_settings
  for select to anon using (is_public);
create policy site_settings_select on public.site_settings
  for select to authenticated using (is_public or (select public.has_permission('settings.view')));
create policy site_settings_update on public.site_settings
  for update to authenticated
  using ((select public.has_permission('settings.manage')))
  with check ((select public.has_permission('settings.manage')));

-- ============================================================ storage: media bucket (§6)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', true, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/avif']);

create policy media_objects_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'media' and (select public.has_permission('media.manage')));
create policy media_objects_update on storage.objects
  for update to authenticated
  using (bucket_id = 'media' and (select public.has_permission('media.manage')))
  with check (bucket_id = 'media' and (select public.has_permission('media.manage')));
create policy media_objects_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'media' and (select public.has_permission('media.manage')));
-- Uploads with upsert/replace read the object first, so staff need select on their bucket too.
create policy media_objects_select on storage.objects
  for select to authenticated
  using (bucket_id = 'media' and (select public.has_permission('media.manage')));
