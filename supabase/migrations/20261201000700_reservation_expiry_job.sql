-- =============================================================================
-- MOVILMAR · Expire unpaid reservations every 5 minutes, inside the database
-- =============================================================================
-- expire_stale_reservations() releases stock held by orders whose payment
-- window ended. Running it with pg_cron needs no HTTP endpoint and no secret,
-- and keeps working even if the app is down. The reconcile endpoint also
-- calls it (idempotent), so either path alone is enough.
--
-- Environments without pg_cron (the local test harness) skip the schedule.
-- =============================================================================

do $$
begin
  if not exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    raise notice 'pg_cron not available: reservation expiry job not scheduled';
    return;
  end if;

  create extension if not exists pg_cron;

  -- Re-running the migration replaces the job instead of duplicating it.
  if exists (select 1 from cron.job where jobname = 'expire-stale-reservations') then
    perform cron.unschedule('expire-stale-reservations');
  end if;
  perform cron.schedule(
    'expire-stale-reservations',
    '*/5 * * * *',
    'select public.expire_stale_reservations();'
  );
end
$$;
