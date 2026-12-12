-- Local development seed. Permissions are seeded by the migration, not here.
insert into public.resorts (name, slug, address)
values ('Kovalam Resort', 'kovalam-resort', 'Kovalam, Thiruvananthapuram, Kerala')
on conflict (slug) do nothing;
