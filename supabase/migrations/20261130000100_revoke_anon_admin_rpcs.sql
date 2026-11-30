-- =============================================================================
-- MOVILMAR · Tighten admin RPC grants
-- =============================================================================
-- Supabase's default privileges grant EXECUTE on new public functions to
-- `anon` explicitly, so revoking from PUBLIC alone was not enough for
-- admin_record_stock_movement. The function already rejects non-admins
-- (require_admin), but anonymous visitors should not be able to call it at all.
-- =============================================================================

revoke execute on function public.admin_record_stock_movement(uuid, text, integer, text) from anon;

-- Defensive: no admin_* RPC is callable without a session.
do $$
declare
  r record;
begin
  for r in
    select p.oid::regprocedure as fn
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname like 'admin\_%'
  loop
    execute format('revoke execute on function %s from anon', r.fn);
  end loop;
end $$;
