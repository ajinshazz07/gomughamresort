-- 1. A short limit (60 s) used to clear the counters of longer ones after two minutes. Keep every counter two hours:
--    twice the longest window in use (one hour).
create or replace function public.hit_rate_limit(p_key text, p_max int, p_window_seconds int)
returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  w timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  n int;
begin
  delete from private.rate_limits where window_start < now() - make_interval(secs => greatest(p_window_seconds * 2, 7200));
  insert into private.rate_limits as r (key, window_start, hits) values (left(p_key, 120), w, 1)
  on conflict (key, window_start) do update set hits = r.hits + 1
  returning r.hits into n;
  return n <= p_max;
end;
$$;
revoke execute on function public.hit_rate_limit(text, int, int) from public, anon, authenticated;
grant execute on function public.hit_rate_limit(text, int, int) to service_role;

-- 2. Guests may read their own booking row, but not what staff wrote about it. Staff pages read these columns on the
--    server after checking bookings.view. A column added to bookings later needs its own grant here.
do $$
declare
  cols text;
begin
  select string_agg(quote_ident(attname), ', ' order by attnum) into cols
  from pg_catalog.pg_attribute
  where attrelid = 'public.bookings'::regclass and attnum > 0 and not attisdropped
    and attname not in ('staff_note', 'cancel_reason', 'created_by');
  revoke select on public.bookings from authenticated;
  execute format('grant select (%s) on public.bookings to authenticated', cols);
end;
$$;
