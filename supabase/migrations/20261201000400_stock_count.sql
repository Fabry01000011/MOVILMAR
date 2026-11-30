-- =============================================================================
-- MOVILMAR · Physical stock count
-- =============================================================================
-- The admin counts the shelf and types the number. The difference against
-- the current on-hand is computed HERE, with the variant row locked, so a
-- sale landing at the same moment cannot make the adjustment wrong.
-- A count equal to the current stock records nothing.
-- =============================================================================

create or replace function public.admin_set_stock_count(
  p_variant_id uuid,
  p_counted    integer,
  p_reason     text default null
)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_on_hand integer;
begin
  perform app_private.require_admin();

  if p_counted is null or p_counted < 0 then
    raise exception 'counted stock must be zero or more' using errcode = '22023';
  end if;

  select stock_on_hand into v_on_hand
  from public.product_variants
  where id = p_variant_id
  for update;
  if not found then
    raise exception 'variant % not found', p_variant_id using errcode = 'P0002';
  end if;

  if p_counted = v_on_hand then
    return v_on_hand;
  end if;

  return public.admin_record_stock_movement(
    p_variant_id, 'adjustment', p_counted - v_on_hand,
    coalesce(nullif(trim(p_reason), ''), 'Conteo físico'));
end;
$$;

revoke all on function public.admin_set_stock_count(uuid, integer, text) from public, anon;
grant execute on function public.admin_set_stock_count(uuid, integer, text) to authenticated;
