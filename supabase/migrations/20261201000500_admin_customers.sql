-- =============================================================================
-- MOVILMAR · Customers view for the backoffice
-- =============================================================================
-- Guests can buy without an account, so "customers" are derived from orders,
-- grouped by email (case-insensitive). Name and phone come from the most
-- recent order. Spend counts only orders whose payment was approved.
-- SECURITY INVOKER + require_admin(): reads go through the admin RLS policy.
-- =============================================================================

create or replace function public.admin_list_customers(
  p_query  text default null,
  p_limit  integer default 50,
  p_offset integer default 0
)
returns table (
  email           text,
  first_name      text,
  last_name       text,
  phone           text,
  has_account     boolean,
  orders_count    bigint,
  paid_orders     bigint,
  spent_cents     bigint,
  last_order_at   timestamptz,
  last_order_id   uuid,
  total_count     bigint
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_q text := nullif(trim(p_query), '');
begin
  perform app_private.require_admin();

  return query
  with grouped as (
    select lower(o.customer_email) as email,
           count(*) as orders_count,
           count(*) filter (where o.payment_status = 'approved') as paid_orders,
           coalesce(sum(o.total_ars_cents) filter (where o.payment_status = 'approved'), 0)::bigint as spent_cents,
           bool_or(o.user_id is not null) as has_account,
           max(o.created_at) as last_order_at
    from public.orders o
    group by lower(o.customer_email)
  ),
  latest as (
    select distinct on (lower(o.customer_email))
           lower(o.customer_email) as email, o.id, o.customer_first_name,
           o.customer_last_name, o.customer_phone
    from public.orders o
    order by lower(o.customer_email), o.created_at desc
  ),
  joined as (
    select g.email, l.customer_first_name as first_name, l.customer_last_name as last_name,
           l.customer_phone as phone, g.has_account, g.orders_count, g.paid_orders,
           g.spent_cents, g.last_order_at, l.id as last_order_id
    from grouped g join latest l using (email)
    where v_q is null
       or g.email like '%' || lower(v_q) || '%'
       or lower(l.customer_first_name || ' ' || l.customer_last_name) like '%' || lower(v_q) || '%'
       or regexp_replace(l.customer_phone, '\D', '', 'g') like '%' || regexp_replace(v_q, '\D', '', 'g') || '%'
          and regexp_replace(v_q, '\D', '', 'g') <> ''
  )
  select j.*, count(*) over () as total_count
  from joined j
  order by j.last_order_at desc
  limit least(greatest(p_limit, 1), 100)
  offset greatest(p_offset, 0);
end;
$$;

revoke all on function public.admin_list_customers(text, integer, integer) from public, anon;
grant execute on function public.admin_list_customers(text, integer, integer) to authenticated;
