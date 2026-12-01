-- =============================================================================
-- MOVILMAR · Sales report for the backoffice
-- =============================================================================
-- Revenue counts orders whose payment is APPROVED (refunded and pending are
-- excluded), grouped by the Buenos Aires calendar day the order was placed.
-- Ranges are inclusive local dates, at most 366 days.
-- SECURITY INVOKER + require_admin(): reads go through the admin RLS policy.
-- =============================================================================

create or replace function public.admin_sales_report(p_from date, p_to date)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_tz   constant text := 'America/Argentina/Buenos_Aires';
  v_from timestamptz;
  v_to   timestamptz;
begin
  perform app_private.require_admin();

  if p_from is null or p_to is null or p_from > p_to then
    raise exception 'invalid date range' using errcode = '22023';
  end if;
  if p_to - p_from > 366 then
    raise exception 'the range can span at most 366 days' using errcode = '22023';
  end if;

  v_from := p_from::timestamp at time zone v_tz;
  v_to   := (p_to + 1)::timestamp at time zone v_tz;

  return (
    with ranged as (
      select o.*, (o.created_at at time zone v_tz)::date as local_day
      from public.orders o
      where o.created_at >= v_from and o.created_at < v_to
    ),
    paid as (
      select * from ranged where payment_status = 'approved'
    ),
    units as (
      select coalesce(sum(i.quantity), 0) as n
      from public.order_items i join paid p on p.id = i.order_id
    )
    select jsonb_build_object(
      'totals', jsonb_build_object(
        'revenue_cents', coalesce((select sum(total_ars_cents) from paid), 0),
        'paid_orders', (select count(*) from paid),
        'avg_ticket_cents', coalesce((select round(avg(total_ars_cents)) from paid), 0),
        'units', (select n from units),
        'placed_orders', (select count(*) from ranged),
        'cancelled_orders', (select count(*) from ranged where order_status = 'cancelled'),
        'expired_orders', (select count(*) from ranged where order_status = 'expired'),
        'refunded_orders', (select count(*) from ranged where payment_status = 'refunded')
      ),
      'by_day', (
        select coalesce(jsonb_agg(jsonb_build_object(
                 'day', d::date,
                 'revenue_cents', coalesce(x.revenue, 0),
                 'orders', coalesce(x.orders, 0)) order by d), '[]'::jsonb)
        from generate_series(p_from, p_to, interval '1 day') d
        left join (
          select local_day, sum(total_ars_cents) as revenue, count(*) as orders
          from paid group by local_day
        ) x on x.local_day = d::date
      ),
      'by_payment_method', (
        select coalesce(jsonb_agg(jsonb_build_object(
                 'method', payment_method, 'orders', n, 'revenue_cents', revenue) order by revenue desc), '[]'::jsonb)
        from (select payment_method, count(*) n, sum(total_ars_cents) revenue from paid group by payment_method) m
      ),
      'by_delivery_method', (
        select coalesce(jsonb_agg(jsonb_build_object(
                 'method', delivery_method, 'orders', n) order by n desc), '[]'::jsonb)
        from (select delivery_method, count(*) n from paid group by delivery_method) m
      ),
      'top_products', (
        select coalesce(jsonb_agg(t order by t.units desc, t.revenue_cents desc), '[]'::jsonb)
        from (
          select i.product_name_snapshot as name, i.product_id,
                 sum(i.quantity) as units, sum(i.line_total_ars_cents) as revenue_cents
          from public.order_items i join paid p on p.id = i.order_id
          group by i.product_name_snapshot, i.product_id
          order by sum(i.quantity) desc, sum(i.line_total_ars_cents) desc
          limit 10
        ) t
      )
    )
  );
end;
$$;

revoke all on function public.admin_sales_report(date, date) from public, anon;
grant execute on function public.admin_sales_report(date, date) to authenticated;
