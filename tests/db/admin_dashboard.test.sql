-- =============================================================================
-- Admin dashboard summary tests. Run with `pnpm test:db`.
-- Runs inside one transaction that is rolled back at the end.
-- =============================================================================
\set ON_ERROR_STOP 1
set client_min_messages = warning;

begin;

create schema test_dash;

create function test_dash.assert(p_condition boolean, p_message text) returns void
language plpgsql as $$
begin
  if p_condition is not true then
    raise exception 'ASSERTION FAILED: %', p_message;
  end if;
end;
$$;
grant usage on schema test_dash to anon, authenticated;
grant execute on all functions in schema test_dash to anon, authenticated;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000d1', 'admin-dash@movilmar.test'),
  ('00000000-0000-0000-0000-0000000000d2', 'cliente-dash@movilmar.test');
insert into public.user_roles (user_id, role) values
  ('00000000-0000-0000-0000-0000000000d1', 'admin');

insert into public.products (id, name, slug, is_active) values
  ('e0000000-0000-0000-0000-000000000001', 'Activo con poco stock', 'dash-activo', true),
  ('e0000000-0000-0000-0000-000000000002', 'Oculto sin stock', 'dash-oculto', false);

select set_config('app.stock_change', 'on', true);
insert into public.product_variants (product_id, sku, price_ars_cents, stock_on_hand, low_stock_threshold) values
  ('e0000000-0000-0000-0000-000000000001', 'DASH-1', 1000, 1, 2),
  ('e0000000-0000-0000-0000-000000000002', 'DASH-2', 1000, 0, 2);
select set_config('app.stock_change', 'off', true);

-- -----------------------------------------------------------------------------
-- Admin sees real counts; hidden products never count as low stock.
-- -----------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000d1', true);

select test_dash.assert(
  (public.admin_dashboard_summary() ->> 'products_hidden')::int >= 1,
  'hidden products are counted');
select test_dash.assert(
  (select count(*) from jsonb_array_elements(public.admin_dashboard_summary() -> 'low_stock') e
   where e ->> 'sku' = 'DASH-1') = 1,
  'active variant at or below its threshold is listed as low stock');
select test_dash.assert(
  (select count(*) from jsonb_array_elements(public.admin_dashboard_summary() -> 'low_stock') e
   where e ->> 'sku' = 'DASH-2') = 0,
  'variants of hidden products are not low-stock alerts');
select test_dash.assert(
  (public.admin_dashboard_summary() -> 'sales_today' ->> 'total_cents')::bigint >= 0,
  'sales totals are present');

-- -----------------------------------------------------------------------------
-- A customer is rejected; an anonymous visitor cannot even call it.
-- -----------------------------------------------------------------------------
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000d2', true);
do $$
begin
  perform public.admin_dashboard_summary();
  raise exception 'ASSERTION FAILED: customer read the admin dashboard';
exception when insufficient_privilege then null;
end $$;

reset role;
set local role anon;
do $$
begin
  perform public.admin_dashboard_summary();
  raise exception 'ASSERTION FAILED: anon executed the admin dashboard';
exception when insufficient_privilege then null;
end $$;

reset role;
rollback;
