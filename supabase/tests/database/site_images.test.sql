-- Site image slots: anyone can read them, media managers can change them, nobody else can.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at) values
  ('00000000-0000-0000-0000-000000000000','c9000000-0000-0000-0000-00000000000e','authenticated','authenticated','si-e@test.local','{"full_name":"Editor"}',now(),now()),
  ('00000000-0000-0000-0000-000000000000','c9000000-0000-0000-0000-00000000000f','authenticated','authenticated','si-f@test.local','{"full_name":"Front"}',now(),now());
update public.profiles set role = 'editor'     where id = 'c9000000-0000-0000-0000-00000000000e';
update public.profiles set role = 'front_desk' where id = 'c9000000-0000-0000-0000-00000000000f';

create function pg_temp.as_user(uid text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true) $$;
grant execute on function pg_temp.as_user(text) to authenticated;

select is((select count(*) from public.site_settings where setting_key like 'image.%')::int, 18, 'one setting per photo slot');

set local role anon;
select is((select count(*) from public.site_settings where setting_key = 'image.hero.1')::int, 1, 'visitors can read the slots');
reset role;

set local role authenticated;
select pg_temp.as_user('c9000000-0000-0000-0000-00000000000e');
update public.site_settings set setting_value = 'abc' where setting_key = 'image.hero.1';
select is((select setting_value from public.site_settings where setting_key = 'image.hero.1'), 'abc', 'an editor changes a photo slot');
update public.site_settings set setting_value = '+91 1' where setting_key = 'phone';
select is((select setting_value from public.site_settings where setting_key = 'phone'), '', 'an editor still cannot change contact settings');

select pg_temp.as_user('c9000000-0000-0000-0000-00000000000f');
update public.site_settings set setting_value = 'zzz' where setting_key = 'image.hero.2';
select is((select setting_value from public.site_settings where setting_key = 'image.hero.2'), '', 'front desk cannot change a photo slot');

select * from finish();
rollback;
