-- Clears two warnings from the Supabase advisors. Neither changes what anyone can do.

-- 1. profiles had three permissive UPDATE policies for signed-in users; Postgres runs all of them on every update.
--    One policy with the same three conditions OR-ed together lets exactly the same rows through.
--    (protect_profile_role still refuses role / is_active changes without staff.manage.)
drop policy profiles_update_own on public.profiles;
drop policy profiles_update_staff on public.profiles;
drop policy profiles_update_guest on public.profiles;

create policy profiles_update on public.profiles
  for update to authenticated
  using (
    id = (select auth.uid())
    or (select public.has_permission('staff.manage'))
    or (role = 'customer' and (select public.has_permission('guests.manage')))
  )
  with check (
    id = (select auth.uid())
    or (select public.has_permission('staff.manage'))
    or (role = 'customer' and (select public.has_permission('guests.manage')))
  );

-- 2. pg_net was created in the public schema and cannot be moved, so it is dropped and created again in
--    `extensions`. Its own objects live in the `net` schema either way, so private.kick_ota_worker() keeps
--    working. Both statements run in this one transaction, so the every-minute cron never sees a gap.
drop extension if exists pg_net;
create extension pg_net with schema extensions;
