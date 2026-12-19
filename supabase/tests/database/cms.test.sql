-- Phase 2 CMS: pages, sections, media, facilities, site settings, storage.
-- Follows docs/architecture/roles-and-permissions.md §5 (Phase 2 rows), §6 and §9.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- ---------------------------------------------------------------- setup (as postgres)
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at) values
  ('00000000-0000-0000-0000-000000000000','c0000000-0000-0000-0000-00000000000e','authenticated','authenticated','cms-e@test.local','{"full_name":"Editor"}',now(),now()),
  ('00000000-0000-0000-0000-000000000000','c0000000-0000-0000-0000-00000000000f','authenticated','authenticated','cms-f@test.local','{"full_name":"Front"}',now(),now()),
  ('00000000-0000-0000-0000-000000000000','c0000000-0000-0000-0000-00000000000a','authenticated','authenticated','cms-a@test.local','{"full_name":"Admin"}',now(),now());
update public.profiles set role = 'editor'     where id = 'c0000000-0000-0000-0000-00000000000e';
update public.profiles set role = 'front_desk' where id = 'c0000000-0000-0000-0000-00000000000f';
update public.profiles set role = 'admin'      where id = 'c0000000-0000-0000-0000-00000000000a';

insert into public.media_library (id, storage_path, file_name, mime_type, size_bytes, alt_text)
values ('d0000000-0000-0000-0000-000000000001', 'test/pool.jpg', 'pool.jpg', 'image/jpeg', 1000, 'Pool');

insert into public.cms_pages (id, title, slug, status, published_content, published_at) values
  ('e0000000-0000-0000-0000-000000000001', 'Published T', 'pgtap-published', 'published',
   '{"version":1,"title":"Published T","seo":{"title":"Published T","description":null,"canonicalUrl":null,"ogImageId":null,"noIndex":false},"sections":[]}', now()),
  ('e0000000-0000-0000-0000-000000000002', 'Draft T', 'pgtap-draft', 'draft', null, null);

insert into public.cms_sections (page_id, section_type, content_json, sort_order) values
  ('e0000000-0000-0000-0000-000000000002', 'gallery', '{"imageIds":["d0000000-0000-0000-0000-000000000001"]}', 0);

insert into public.facilities (id, name, image_id, is_published) values
  ('f0000000-0000-0000-0000-000000000001', 'Pool T', 'd0000000-0000-0000-0000-000000000001', true),
  ('f0000000-0000-0000-0000-000000000002', 'Hidden T', null, false);

-- ---------------------------------------------------------------- structure
select ok((select relrowsecurity from pg_class where oid = 'public.cms_pages'::regclass), 'RLS on cms_pages');
select ok((select relrowsecurity from pg_class where oid = 'public.cms_sections'::regclass), 'RLS on cms_sections');
select ok((select relrowsecurity from pg_class where oid = 'public.media_library'::regclass), 'RLS on media_library');
select ok((select relrowsecurity from pg_class where oid = 'public.facilities'::regclass), 'RLS on facilities');
select ok((select relrowsecurity from pg_class where oid = 'public.site_settings'::regclass), 'RLS on site_settings');
select is((select public from storage.buckets where id = 'media'), true, 'media bucket is public');
select is((select file_size_limit from storage.buckets where id = 'media')::bigint, 5242880::bigint, 'media bucket limit is 5 MB');
select is((select count(*) from public.site_settings where setting_key not like 'image.%')::int, 11, '11 site settings keys seeded');
select throws_ok(
  $$ insert into public.cms_pages (title, slug, status) values ('Bad', 'pgtap-bad', 'published') $$,
  '23514', null, 'published page must have content and published_at');
select throws_ok(
  $$ insert into public.cms_pages (title, slug) values ('Bad', 'Bad Slug') $$,
  '23514', null, 'slug format is enforced');

-- ---------------------------------------------------------------- anon
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select is((select count(*) from public.cms_pages where slug in ('pgtap-published','pgtap-draft'))::int, 1, 'anon sees only published pages');
select is((select published_content->>'title' from public.cms_pages where slug = 'pgtap-published'), 'Published T', 'anon reads the published snapshot');
select throws_ok($$ select title from public.cms_pages $$, '42501', null, 'anon cannot read draft columns');
select throws_ok($$ select show_in_nav from public.cms_pages $$, '42501', null, 'anon reads menu settings only from the snapshot');
select throws_ok($$ select * from public.cms_sections $$, '42501', null, 'anon cannot read draft sections');
select is((select count(*) from public.facilities where id in ('f0000000-0000-0000-0000-000000000001','f0000000-0000-0000-0000-000000000002'))::int, 1, 'anon sees only published facilities');
select is((select count(*) from public.media_library where id = 'd0000000-0000-0000-0000-000000000001')::int, 1, 'anon can read media metadata');
select is((select count(*) from public.site_settings)::int, (select count(*) from public.site_settings where is_public)::int, 'anon sees public settings only');
select throws_ok($$ insert into public.media_library (storage_path, file_name, mime_type, size_bytes) values ('x/y.jpg','y.jpg','image/jpeg',1) $$, '42501', null, 'anon cannot add media');
reset role;
reset request.jwt.claims;

-- ---------------------------------------------------------------- editor
set local role authenticated;
set local request.jwt.claims to '{"sub":"c0000000-0000-0000-0000-00000000000e","role":"authenticated"}';
select lives_ok($$ insert into public.cms_pages (id, title, slug) values ('e0000000-0000-0000-0000-000000000003', 'Editor page', 'pgtap-editor') $$, 'editor creates a draft page');
select lives_ok($$ insert into public.cms_sections (page_id, section_type, content_json) values ('e0000000-0000-0000-0000-000000000003', 'text', '{"body":"Hi"}') $$, 'editor adds a section');
select is((select count(*) from public.cms_sections where page_id = 'e0000000-0000-0000-0000-000000000003')::int, 1, 'editor reads draft sections');
select lives_ok($$ update public.cms_pages set status = 'published', published_at = now(),
  published_content = '{"version":1,"title":"Editor page","seo":{"title":"Editor page","description":null,"canonicalUrl":null,"ogImageId":null,"noIndex":false},"sections":[]}'
  where id = 'e0000000-0000-0000-0000-000000000003' $$, 'editor with cms.publish can publish');
select lives_ok($$ insert into public.media_library (storage_path, file_name, mime_type, size_bytes) values ('test/e.jpg','e.jpg','image/jpeg',10) $$, 'editor adds media');
update public.site_settings set setting_value = 'hacked' where setting_key = 'phone';
reset role;
reset request.jwt.claims;
select isnt((select setting_value from public.site_settings where setting_key = 'phone'), 'hacked', 'editor cannot change site settings');

-- editor without cms.publish (removed for this transaction only)
delete from public.role_permissions where role = 'editor' and permission = 'cms.publish';
set local role authenticated;
set local request.jwt.claims to '{"sub":"c0000000-0000-0000-0000-00000000000e","role":"authenticated"}';
select throws_ok($$ update public.cms_pages set status = 'draft', published_content = null, published_at = null where id = 'e0000000-0000-0000-0000-000000000003' $$, '42501', null, 'without cms.publish an editor cannot unpublish');
select throws_ok($$ insert into public.cms_pages (title, slug, status, published_content, published_at) values ('X', 'pgtap-x', 'published', '{}', now()) $$, '42501', null, 'without cms.publish an editor cannot insert a published page');
select lives_ok($$ update public.cms_pages set title = 'Renamed' where id = 'e0000000-0000-0000-0000-000000000003' $$, 'without cms.publish an editor can still edit the title');
select throws_ok($$ update public.facilities set is_published = false where id = 'f0000000-0000-0000-0000-000000000001' $$, '42501', null, 'without cms.publish an editor cannot unpublish a facility');
reset role;
reset request.jwt.claims;

-- ---------------------------------------------------------------- front desk
set local role authenticated;
set local request.jwt.claims to '{"sub":"c0000000-0000-0000-0000-00000000000f","role":"authenticated"}';
select throws_ok($$ insert into public.cms_pages (title, slug) values ('FD', 'pgtap-fd') $$, '42501', null, 'front desk cannot create pages');
select is((select count(*) from public.cms_sections)::int, 0, 'front desk cannot read draft sections');
select throws_ok($$ insert into public.media_library (storage_path, file_name, mime_type, size_bytes) values ('test/f.jpg','f.jpg','image/jpeg',10) $$, '42501', null, 'front desk cannot add media');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('media', 'test/fd.jpg') $$, '42501', null, 'front desk cannot upload to the media bucket');
reset role;
reset request.jwt.claims;

-- ---------------------------------------------------------------- admin settings
set local role authenticated;
set local request.jwt.claims to '{"sub":"c0000000-0000-0000-0000-00000000000a","role":"authenticated"}';
update public.site_settings set setting_value = '+91 98470 12345' where setting_key = 'phone';
reset role;
reset request.jwt.claims;
select is((select setting_value from public.site_settings where setting_key = 'phone'), '+91 98470 12345', 'admin changes site settings');

-- ---------------------------------------------------------------- publish timestamps
update public.cms_pages set published_at = '2000-01-01' where id = 'e0000000-0000-0000-0000-000000000001';
select is((select published_at = updated_at from public.cms_pages where id = 'e0000000-0000-0000-0000-000000000001'), true, 'publishing stamps published_at with the database time');

-- ---------------------------------------------------------------- media usage
select ok(exists(select 1 from public.media_usage('d0000000-0000-0000-0000-000000000001') where kind = 'facility' and label = 'Pool T'), 'media_usage finds the facility');
select ok(exists(select 1 from public.media_usage('d0000000-0000-0000-0000-000000000001') where kind = 'section' and label = 'Draft T'), 'media_usage finds the draft section');
select is((select count(*) from public.media_usage(gen_random_uuid()))::int, 0, 'unused media has no usage');

-- ---------------------------------------------------------------- privileges for trigger helpers
select ok(has_function_privilege('authenticated', 'public.media_usage(uuid)', 'execute'), 'authenticated can call media_usage');
select ok(not has_function_privilege('anon', 'public.media_usage(uuid)', 'execute'), 'anon cannot call media_usage');

select * from finish();
rollback;
