-- =============================================================================
-- Admin accounts cannot place orders. Run with `pnpm test:db`.
-- =============================================================================
\set ON_ERROR_STOP 1
set client_min_messages = warning;

begin;

create schema test_aco;
create function test_aco.assert(p_condition boolean, p_message text) returns void
language plpgsql as $$
begin
  if p_condition is not true then raise exception 'ASSERTION FAILED: %', p_message; end if;
end;
$$;
grant usage on schema test_aco to service_role;
grant execute on all functions in schema test_aco to service_role;

insert into auth.users (id, email, email_confirmed_at) values
  ('ac000000-0000-0000-0000-00000000000a', 'admin-aco@movilmar.test', now()),
  ('ac000000-0000-0000-0000-00000000000c', 'cliente-aco@movilmar.test', now());
insert into public.user_roles (user_id, role) values ('ac000000-0000-0000-0000-00000000000a', 'admin');

insert into public.products (id, name, slug, is_active)
values ('ac100000-0000-0000-0000-000000000001', 'Funda aco', 'funda-aco', true);
select set_config('app.stock_change', 'on', true);
insert into public.product_variants (id, product_id, sku, price_ars_cents, stock_on_hand)
values ('ac200000-0000-0000-0000-000000000001', 'ac100000-0000-0000-0000-000000000001', 'ACO-1', 1000, 5);
select set_config('app.stock_change', 'off', true);

set local role service_role;

do $$
begin
  perform public.checkout_create_order(
    'ac000000-0000-0000-0000-00000000000a', repeat('a', 64),
    '{"first_name":"A","last_name":"D","email":"admin-aco@movilmar.test","phone":"1144445555"}',
    '[{"variant_id":"ac200000-0000-0000-0000-000000000001","quantity":1}]', 'cash_on_pickup', 'pickup');
  raise exception 'ASSERTION FAILED (no error): an admin account placed an order';
exception when insufficient_privilege then null;
end $$;

select test_aco.assert(
  (select stock_reserved from public.product_variants where sku = 'ACO-1') = 0,
  'the refused order reserved no stock');

select test_aco.assert(
  (select count(*) from public.checkout_create_order(
    'ac000000-0000-0000-0000-00000000000c', repeat('c', 64),
    '{"first_name":"C","last_name":"L","email":"cliente-aco@movilmar.test","phone":"1144445555"}',
    '[{"variant_id":"ac200000-0000-0000-0000-000000000001","quantity":1}]', 'cash_on_pickup', 'pickup')) = 1,
  'customers can still order');

select test_aco.assert(
  (select count(*) from public.checkout_create_order(
    null, repeat('b', 64),
    '{"first_name":"G","last_name":"I","email":"admin-aco@movilmar.test","phone":"1144445555"}',
    '[{"variant_id":"ac200000-0000-0000-0000-000000000001","quantity":1}]', 'cash_on_pickup', 'pickup')) = 1,
  'guests can still order (including staff, signed out)');

reset role;
rollback;

\echo 'admin_cannot_order.test.sql: all assertions passed'
