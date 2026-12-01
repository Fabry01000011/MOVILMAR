-- =============================================================================
-- Fixed-window rate limiting for public endpoints (first use: checkout).
--
-- Without it, anyone could loop "cash on pickup" orders and keep the whole
-- catalog reserved. Keys are opaque (the server sends a hash of the client
-- IP, never the IP itself). Server-only: called with the secret key.
-- =============================================================================

create table public.rate_limit_counters (
  bucket       text        not null check (char_length(bucket) between 1 and 40),
  key          text        not null check (char_length(key) between 1 and 128),
  window_start timestamptz not null,
  hits         integer     not null default 1 check (hits > 0),
  primary key (bucket, key, window_start)
);

comment on table public.rate_limit_counters is
  'Request counters per bucket/key/window. Server-only (RLS on, no policies).';

-- Purges by age without scanning the whole table.
create index rate_limit_counters_window_idx on public.rate_limit_counters (window_start);

alter table public.rate_limit_counters enable row level security;
revoke all on public.rate_limit_counters from anon, authenticated;

/**
 * Counts one hit for (bucket, key) in the current window and returns whether
 * it is still within p_max. Atomic under concurrency (single upsert).
 */
create or replace function public.rate_limit_hit(
  p_bucket text,
  p_key text,
  p_max integer,
  p_window_seconds integer
)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_window timestamptz;
  v_hits integer;
begin
  if p_max < 1 or p_window_seconds < 1 or p_window_seconds > 86400 then
    raise exception 'invalid rate limit' using errcode = '22023';
  end if;

  v_window := to_timestamp(
    floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);

  insert into public.rate_limit_counters as c (bucket, key, window_start)
  values (p_bucket, p_key, v_window)
  on conflict (bucket, key, window_start) do update set hits = c.hits + 1
  returning c.hits into v_hits;

  -- Windows are at most a day long; older rows are dead weight.
  delete from public.rate_limit_counters
  where window_start < now() - interval '2 days';

  return v_hits <= p_max;
end;
$$;

revoke execute on function public.rate_limit_hit(text, text, integer, integer) from public, anon, authenticated;
grant execute on function public.rate_limit_hit(text, text, integer, integer) to service_role;
