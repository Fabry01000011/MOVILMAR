-- =============================================================================
-- Customer account helpers. Run with `pnpm test:db`. Rolled back at the end.
-- =============================================================================
\set ON_ERROR_STOP 1
set client_min_messages = warning;

begin;

create schema test_acc;
create function test_acc.assert(p_condition boolean, p_message text) returns void
language plpgsql as $$
begin
  if p_condition is not true then raise exception 'ASSERTION FAILED: %', p_message; end if;
end;
$$;
grant usage on schema test_acc to anon, authenticated, service_role;
grant execute on all functions in schema test_acc to anon, authenticated, service_role;

insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000c1', 'Luz@Example.com', now()),
  ('00000000-0000-0000-0000-0000000000c2', 'sinverificar@example.com', null),
  ('00000000-0000-0000-0000-0000000000c3', 'otra@example.com', now());

insert into public.products (id, name, slug, is_active) values
  ('c1000000-0000-0000-0000-000000000001', 'Cable cuentas', 'cable-cuentas', true);
select set_config('app.stock_change', 'on', true);
insert into public.product_variants (id, product_id, sku, price_ars_cents, stock_on_hand) values
  ('c2000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 'ACC-1', 1000, 20);
select set_config('app.stock_change', 'off', true);

-- Guest orders for luz@ and for the unverified address.
set local role service_role;
select public.checkout_create_order(null, repeat('d', 64),
  '{"first_name":"Luz","last_name":"Gómez","email":"luz@example.com","phone":"1144445555"}',
  '[{"variant_id":"c2000000-0000-0000-0000-000000000001","quantity":1}]', 'cash_on_pickup', 'pickup');
select public.checkout_create_order(null, repeat('e', 64),
  '{"first_name":"X","last_name":"Y","email":"sinverificar@example.com","phone":"1144445555"}',
  '[{"variant_id":"c2000000-0000-0000-0000-000000000001","quantity":1}]', 'cash_on_pickup', 'pickup');
reset role;

-- -----------------------------------------------------------------------------
-- Claiming guest orders.
-- -----------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c3', true);
select test_acc.assert(public.account_claim_guest_orders() = 0, 'a different verified email claims nothing');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c2', true);
select test_acc.assert(public.account_claim_guest_orders() = 0, 'an unverified email claims nothing');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', true);
select test_acc.assert(public.account_claim_guest_orders() = 1, 'verified email claims its guest order (case-insensitive)');
select test_acc.assert(
  (select count(*) from public.orders) = 1,
  'after claiming, RLS lets the owner see exactly that order');
select test_acc.assert(public.account_claim_guest_orders() = 0, 'claiming is idempotent');

-- Customers still cannot move orders themselves.
do $$
declare n int;
begin
  update public.orders set user_id = '00000000-0000-0000-0000-0000000000c1' where user_id is null;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'ASSERTION FAILED: customer reassigned an order'; end if;
exception when insufficient_privilege then null;
end $$;

-- -----------------------------------------------------------------------------
-- Default address.
-- -----------------------------------------------------------------------------
insert into public.addresses (id, user_id, recipient_name, phone, street, street_number, city, province, postal_code, is_default) values
  ('a1000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 'Luz', '1144445555', 'Calle', '1', 'CABA', 'CABA', '1163', true),
  ('a1000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000c1', 'Luz', '1144445555', 'Otra', '2', 'CABA', 'CABA', '1163', false);
select public.account_set_default_address('a1000000-0000-0000-0000-000000000002');
select test_acc.assert(
  (select id from public.addresses where is_default) = 'a1000000-0000-0000-0000-000000000002',
  'the default moves to the chosen address, and only one stays default');

reset role;
insert into public.addresses (id, user_id, recipient_name, phone, street, street_number, city, province, postal_code) values
  ('a1000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000000c3', 'Otra', '1144445555', 'Ajena', '3', 'CABA', 'CABA', '1163');
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', true);
do $$
begin
  perform public.account_set_default_address('a1000000-0000-0000-0000-000000000003');
  raise exception 'ASSERTION FAILED: set another user''s address as default';
exception when sqlstate 'P0002' then null;
end $$;
reset role;

set local role anon;
do $$
begin
  perform public.account_claim_guest_orders();
  raise exception 'ASSERTION FAILED: anon called account_claim_guest_orders';
exception when insufficient_privilege then null;
end $$;
reset role;

\echo account.test.sql: all assertions passed
rollback;
