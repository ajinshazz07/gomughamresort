-- Site images: which library photo is shown in each photo slot on the home page.
-- One site_settings row per slot ('image.<slot>'); the value is a media_library id, or '' for the built-in default photo.

insert into public.site_settings (setting_key, setting_value) values
  ('image.hero.1', ''), ('image.hero.2', ''), ('image.hero.3', ''),
  ('image.hero.4', ''), ('image.hero.5', ''), ('image.hero.6', ''),
  ('image.experience.1', ''), ('image.experience.2', ''), ('image.experience.3', ''), ('image.experience.4', ''),
  ('image.dining', ''),
  ('image.wellness', ''),
  ('image.gallery.1', ''), ('image.gallery.2', ''), ('image.gallery.3', ''),
  ('image.gallery.4', ''), ('image.gallery.5', ''), ('image.gallery.6', '')
on conflict (setting_key) do nothing;

-- People who manage the media library can change the photo slots (and only those rows).
create policy site_images_update on public.site_settings
  for update to authenticated
  using (setting_key like 'image.%' and (select public.has_permission('media.manage')))
  with check (setting_key like 'image.%' and (select public.has_permission('media.manage')));
