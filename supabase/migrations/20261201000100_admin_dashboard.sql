-- =============================================================================
-- MOVILMAR · Admin dashboard summary
-- =============================================================================
-- One round trip for the panel home. SECURITY INVOKER: every read goes
-- through the caller's RLS (admins can read all rows), and require_admin()
-- rejects anyone else up front with a clear error.
--
-- "Today" and "last 7 days" are calendar days in Buenos Aires, where the
-- store operates, not UTC days.
-- =============================================================================

create or replace function public.admin_dashboard_summary()
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_today_start timestamptz :=
    (date_trunc('day', now() at time zone 'America/Argentina/Buenos_Aires'))
      at time zone 'America/Argentina/Buenos_Aires';
  v_result jsonb;
begin
  perform app_private.require_admin();

  select jsonb_build_object(
    'sales_today', (
      select jsonb_build_object(
        'orders', count(*),
        'total_cents', coalesce(sum(o.total_ars_cents), 0))
      from public.orders o
      where o.payment_status = 'approved' and o.created_at >= v_today_start),
    'sales_7d', (
      select jsonb_build_object(
        'orders', count(*),
        'total_cents', coalesce(sum(o.total_ars_cents), 0))
      from public.orders o
      where o.payment_status = 'approved'
        and o.created_at >= v_today_start - interval '6 days'),
    'orders_open', (
      select count(*) from public.orders o
      where o.order_status in ('pending', 'confirmed', 'preparing', 'ready_for_pickup', 'shipped')),
    'orders_to_prepare', (
      select count(*) from public.orders o
      where o.order_status in ('confirmed', 'preparing')),
    'orders_need_review', (
      select count(*) from public.orders o where o.requires_review),
    'transfers_to_confirm', (
      select count(*) from public.orders o
      where o.payment_method = 'bank_transfer'
        and o.payment_status = 'pending'
        and o.order_status = 'pending'),
    'products_active', (
      select count(*) from public.products p where p.is_active),
    'products_hidden', (
      select count(*) from public.products p where not p.is_active),
    'products_without_photos', (
      select count(*) from public.products p
      where not exists (select 1 from public.product_images i where i.product_id = p.id)),
    'low_stock', coalesce((
      select jsonb_agg(row_to_json(s) order by s.available, s.product_name)
      from (
        select v.id as variant_id,
               p.id as product_id,
               p.name as product_name,
               v.sku,
               concat_ws(' / ', v.option1_value, v.option2_value, v.option3_value) as variant_label,
               v.stock_on_hand - v.stock_reserved as available,
               v.low_stock_threshold as threshold
        from public.product_variants v
        join public.products p on p.id = v.product_id
        where p.is_active and v.is_active
          and v.stock_on_hand - v.stock_reserved <= v.low_stock_threshold
        order by v.stock_on_hand - v.stock_reserved, p.name
        limit 10
      ) s), '[]'::jsonb),
    'low_stock_count', (
      select count(*)
      from public.product_variants v
      join public.products p on p.id = v.product_id
      where p.is_active and v.is_active
        and v.stock_on_hand - v.stock_reserved <= v.low_stock_threshold)
  ) into v_result;

  return v_result;
end;
$$;

revoke all on function public.admin_dashboard_summary() from public, anon;
grant execute on function public.admin_dashboard_summary() to authenticated;

-- Explicit, so the invoker function keeps working even if app_private
-- defaults are tightened further.
grant execute on function app_private.require_admin() to authenticated;
