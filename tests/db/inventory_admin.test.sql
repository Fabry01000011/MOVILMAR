-- =============================================================================
-- Admin inventory operations (stock count + manual movements).
-- Run with `pnpm test:db`. Rolled back at the end.
-- =============================================================================
\set ON_ERROR_STOP 1
set client_min_messages = warning;

begin;

create schema test_inv;
create function test_inv.assert(p_condition boolean, p_message text) returns void
language plpgsql as $$
begin
  if p_condition is not true then raise exception 'ASSERTION FAILED: %', p_message; end if;
end;
$$;
create function test_inv.expect_error(p_sql text, p_state text, p_message text) returns void
language plpgsql as $$
begin
  execute p_sql;
  raise exception 'ASSERTION FAILED: % (no error raised)', p_message;
exception when others then
  if sqlstate <> p_state then
    raise exception 'ASSERTION FAILED: % (got % %, expected %)', p_message, sqlstate, sqlerrm, p_state;
  end if;
end;
$$;
grant usage on schema test_inv to anon, authenticated;
grant execute on all functions in schema test_inv to anon, authenticated;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000e1', 'admin-inv@movilmar.test'),
  ('00000000-0000-0000-0000-0000000000e2', 'cliente-inv@movilmar.test');
insert into public.user_roles (user_id, role) values ('00000000-0000-0000-0000-0000000000e1', 'admin');
insert into public.products (id, name, slug, is_active) values
  ('e1000000-0000-0000-0000-000000000001', 'Cable inventario', 'cable-inventario', true);
insert into public.product_variants (id, product_id, sku, price_ars_cents) values
  ('e2000000-0000-0000-0000-000000000001', 'e1000000-0000-0000-0000-000000000001', 'INV-1', 1000);

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000e1', true);

select public.admin_record_stock_movement('e2000000-0000-0000-0000-000000000001', 'restock', 10, null);
select public.admin_record_stock_movement('e2000000-0000-0000-0000-000000000001', 'in_store_sale', 3, null);

select test_inv.assert(
  public.admin_set_stock_count('e2000000-0000-0000-0000-000000000001', 5, null) = 5,
  'count sets the stock to the counted value');
select test_inv.assert(
  (select quantity_delta = -2 and movement_type = 'adjustment' and reason = 'Conteo físico'
   from public.inventory_movements where variant_id = 'e2000000-0000-0000-0000-000000000001'
   order by id desc limit 1),
  'count records the difference as an adjustment with a default reason');

select public.admin_set_stock_count('e2000000-0000-0000-0000-000000000001', 5, 'otra vez');
select test_inv.assert(
  (select count(*) from public.inventory_movements where variant_id = 'e2000000-0000-0000-0000-000000000001') = 3,
  'a count equal to the current stock records nothing');

select test_inv.expect_error($$
  select public.admin_set_stock_count('e2000000-0000-0000-0000-000000000001', -1, null)$$,
  '22023', 'negative counts are rejected');
select test_inv.expect_error($$
  select public.admin_record_stock_movement('e2000000-0000-0000-0000-000000000001', 'loss', 50, 'rotura')$$,
  'P0001', 'stock can never go below zero');
select test_inv.expect_error($$
  select public.admin_record_stock_movement('e2000000-0000-0000-0000-000000000001', 'online_sale', 1, null)$$,
  '22023', 'online sales cannot be recorded by hand');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000e2', true);
select test_inv.expect_error($$
  select public.admin_set_stock_count('e2000000-0000-0000-0000-000000000001', 99, null)$$,
  '42501', 'customers cannot count stock');
reset role;
set local role anon;
select test_inv.expect_error($$
  select public.admin_set_stock_count('e2000000-0000-0000-0000-000000000001', 99, null)$$,
  '42501', 'anonymous visitors cannot call admin_set_stock_count');
reset role;

\echo inventory_admin.test.sql: all assertions passed
rollback;
