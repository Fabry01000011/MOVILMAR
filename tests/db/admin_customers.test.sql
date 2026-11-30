-- =============================================================================
-- Backoffice customers list (derived from orders). Run with `pnpm test:db`.
-- =============================================================================
\set ON_ERROR_STOP 1
set client_min_messages = warning;

begin;

create schema test_cust;
create function test_cust.assert(p_condition boolean, p_message text) returns void
language plpgsql as $$
begin
  if p_condition is not true then raise exception 'ASSERTION FAILED: %', p_message; end if;
end;
$$;
grant usage on schema test_cust to anon, authenticated, service_role;
grant execute on all functions in schema test_cust to anon, authenticated, service_role;
create table test_cust.orders (k text primary key, id uuid);
grant all on test_cust.orders to service_role, authenticated;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000b1', 'admin-cust@movilmar.test'),
  ('00000000-0000-0000-0000-0000000000b2', 'ana@example.com');
insert into public.user_roles (user_id, role) values ('00000000-0000-0000-0000-0000000000b1', 'admin');
insert into public.products (id, name, slug, is_active) values
  ('b1000000-0000-0000-0000-000000000001', 'Cable clientes', 'cable-clientes', true);
select set_config('app.stock_change', 'on', true);
insert into public.product_variants (id, product_id, sku, price_ars_cents, stock_on_hand) values
  ('b2000000-0000-0000-0000-000000000001', 'b1000000-0000-0000-0000-000000000001', 'CLI-1', 100000, 20);
select set_config('app.stock_change', 'off', true);

set local role service_role;
insert into test_cust.orders select 'ana1', order_id from public.checkout_create_order(
  '00000000-0000-0000-0000-0000000000b2', repeat('a', 64),
  '{"first_name":"Ana","last_name":"Pérez","email":"Ana@Example.com","phone":"11 5555-6666"}',
  '[{"variant_id":"b2000000-0000-0000-0000-000000000001","quantity":2}]', 'cash_on_pickup', 'pickup');
insert into test_cust.orders select 'ana2', order_id from public.checkout_create_order(
  null, repeat('b', 64),
  '{"first_name":"Ana María","last_name":"Pérez","email":"ana@example.com","phone":"1155556666"}',
  '[{"variant_id":"b2000000-0000-0000-0000-000000000001","quantity":1}]', 'bank_transfer', 'pickup');
insert into test_cust.orders select 'beto', order_id from public.checkout_create_order(
  null, repeat('c', 64),
  '{"first_name":"Beto","last_name":"Gómez","email":"beto@example.com","phone":"1144443333"}',
  '[{"variant_id":"b2000000-0000-0000-0000-000000000001","quantity":1}]', 'mercadopago', 'pickup');
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b1', true);
select public.admin_confirm_manual_payment((select id from test_cust.orders where k = 'ana1'), 'Pagó en efectivo');

select test_cust.assert(
  (select count(*) from public.admin_list_customers()) = 2,
  'customers are grouped by email, case-insensitively');
select test_cust.assert(
  (select orders_count = 2 and paid_orders = 1 and spent_cents = 200000 and has_account
   from public.admin_list_customers() where email = 'ana@example.com'),
  'counts every order but only approved payments as spend; flags registered buyers');
select test_cust.assert(
  (select first_name from public.admin_list_customers() where email = 'ana@example.com') = 'Ana María',
  'name comes from the most recent order');
select test_cust.assert(
  (select count(*) from public.admin_list_customers('5555 6666')) = 1,
  'search matches phone digits regardless of formatting');
select test_cust.assert(
  (select count(*) from public.admin_list_customers('gómez')) = 1,
  'search matches the name');
select test_cust.assert(
  (select total_count from public.admin_list_customers(null, 1, 0) limit 1) = 2,
  'total_count reports all matches when paginating');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b2', true);
do $$
begin
  perform public.admin_list_customers();
  raise exception 'ASSERTION FAILED: a customer listed all customers';
exception when insufficient_privilege then null;
end $$;
reset role;

\echo admin_customers.test.sql: all assertions passed
rollback;
