-- Contact-form enquiries. Guests never touch this table directly: the website's server action inserts with the
-- service role (after rate limiting), and staff read and mark them handled with the permissions below.

create table public.enquiries (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  phone text not null check (char_length(phone) between 6 and 30),
  email text check (email is null or char_length(email) <= 254),
  check_in date,
  check_out date,
  guests int check (guests is null or guests between 1 and 30),
  message text not null check (char_length(message) between 1 and 2000),
  status text not null default 'new' check (status in ('new', 'handled')),
  handled_by uuid references public.profiles (id) on delete set null,
  handled_at timestamptz,
  created_at timestamptz not null default now(),
  check (check_in is null or check_out is null or check_out > check_in)
);
create index enquiries_status_created_idx on public.enquiries (status, created_at desc);
create index enquiries_handled_by_idx on public.enquiries (handled_by);

alter table public.enquiries enable row level security;

insert into public.permissions (code, description) values
  ('enquiries.view',   'See contact-form enquiries'),
  ('enquiries.manage', 'Mark enquiries as handled');

insert into public.role_permissions (role, permission) values
  ('admin', 'enquiries.view'), ('admin', 'enquiries.manage'),
  ('manager', 'enquiries.view'), ('manager', 'enquiries.manage'),
  ('front_desk', 'enquiries.view'), ('front_desk', 'enquiries.manage');

create policy enquiries_select on public.enquiries
  for select to authenticated
  using ((select public.has_permission('enquiries.view')));

create policy enquiries_update on public.enquiries
  for update to authenticated
  using ((select public.has_permission('enquiries.manage')))
  with check ((select public.has_permission('enquiries.manage')));

revoke all on public.enquiries from public, anon, authenticated;
grant select on public.enquiries to authenticated;
grant update (status, handled_by, handled_at) on public.enquiries to authenticated;
