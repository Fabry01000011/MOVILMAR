-- =============================================================================
-- Rate limiting. Run with `pnpm test:db`.
-- =============================================================================
\set ON_ERROR_STOP 1
set client_min_messages = warning;

begin;

create schema test_rl;
create function test_rl.assert(p_condition boolean, p_message text) returns void
language plpgsql as $$
begin
  if p_condition is not true then raise exception 'ASSERTION FAILED: %', p_message; end if;
end;
$$;
grant usage on schema test_rl to anon, authenticated, service_role;
grant execute on all functions in schema test_rl to anon, authenticated, service_role;

set local role service_role;

select test_rl.assert(
  (select bool_and(public.rate_limit_hit('checkout', 'ip-a', 3, 600)) from generate_series(1, 3)),
  'the first p_max hits are allowed');
select test_rl.assert(
  not public.rate_limit_hit('checkout', 'ip-a', 3, 600),
  'the next hit in the same window is refused');
select test_rl.assert(
  not public.rate_limit_hit('checkout', 'ip-a', 3, 600),
  'it stays refused until the window rolls over');

select test_rl.assert(
  public.rate_limit_hit('checkout', 'ip-b', 3, 600),
  'other keys are counted separately');
select test_rl.assert(
  public.rate_limit_hit('other-bucket', 'ip-a', 3, 600),
  'other buckets are counted separately');

select test_rl.assert(
  (select hits from public.rate_limit_counters where bucket = 'checkout' and key = 'ip-a') = 5,
  'refused hits are still counted (one row per window)');

-- A past window does not count against the current one, and old rows are purged.
reset role;
insert into public.rate_limit_counters (bucket, key, window_start, hits)
values ('checkout', 'ip-c', now() - interval '3 days', 99);
set local role service_role;
select test_rl.assert(
  public.rate_limit_hit('checkout', 'ip-c', 3, 600),
  'hits from an old window are not carried over');
select test_rl.assert(
  not exists (select 1 from public.rate_limit_counters where window_start < now() - interval '2 days'),
  'windows older than two days are purged');

do $$
begin
  perform public.rate_limit_hit('checkout', 'ip-d', 0, 600);
  raise exception 'ASSERTION FAILED (no error): p_max must be positive';
exception when sqlstate '22023' then null;
end $$;
reset role;

-- Not callable from the browser.
set local role anon;
do $$
begin
  perform public.rate_limit_hit('checkout', 'ip-e', 100, 600);
  raise exception 'ASSERTION FAILED (no error): visitors cannot touch the counters';
exception when insufficient_privilege then null;
end $$;
reset role;
set local role authenticated;
do $$
begin
  perform public.rate_limit_hit('checkout', 'ip-e', 100, 600);
  raise exception 'ASSERTION FAILED (no error): customers cannot touch the counters';
exception when insufficient_privilege then null;
end $$;
reset role;

rollback;

\echo 'rate_limit.test.sql: all assertions passed'
