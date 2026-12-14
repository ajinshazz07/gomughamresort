-- Phase 3 final-review fixes.
-- 1. Availability search is reachable only through GET /api/availability, which rate-limits it.
--    Calling the RPC directly with the public anon key skipped the limit.
revoke execute on function public.search_availability(date, date, int, int, int) from anon, authenticated;
grant execute on function public.search_availability(date, date, int, int, int) to service_role;

-- 2. The limiter's cleanup runs on every hit: index it, and keep rows only as long as a window needs.
create index rate_limits_window_start_idx on private.rate_limits (window_start);

create or replace function public.hit_rate_limit(p_key text, p_max int, p_window_seconds int)
returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  w timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  n int;
begin
  delete from private.rate_limits where window_start < now() - make_interval(secs => greatest(p_window_seconds, 60) * 2);
  insert into private.rate_limits as r (key, window_start, hits) values (left(p_key, 120), w, 1)
  on conflict (key, window_start) do update set hits = r.hits + 1
  returning r.hits into n;
  return n <= p_max;
end;
$$;
revoke execute on function public.hit_rate_limit(text, int, int) from public, anon, authenticated;
grant execute on function public.hit_rate_limit(text, int, int) to service_role;
