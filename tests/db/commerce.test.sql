-- =============================================================================
-- Commerce, inventory and RLS tests. Run with `pnpm test:db`.
-- Each block raises on failure; psql stops at the first error.
-- =============================================================================
\set ON_ERROR_STOP 1
set client_min_messages = warning;

create schema test;

create function test.assert(p_condition boolean, p_message text) returns void
language plpgsql as $$
begin
  if p_condition is not true then
    raise exception 'ASSERTION FAILED: %', p_message;
  end if;
end;
$$;

-- Runs p_sql and asserts it fails with p_sqlstate.
create function test.expect_error(p_sql text, p_sqlstate text, p_message text) returns void
language plpgsql as $$
begin
  execute p_sql;
  raise exception 'ASSERTION FAILED (no error): %', p_message;
exception
  when others then
    if sqlerrm like 'ASSERTION FAILED%' then raise; end if;
    if sqlstate <> p_sqlstate then
      raise exception 'ASSERTION FAILED: % (expected %, got % %)', p_message, p_sqlstate, sqlstate, sqlerrm;
    end if;
end;
$$;

create function test.variant(p_sku text) returns public.product_variants
language sql as $$ select * from public.product_variants where sku = p_sku $$;

create function test.order_by_number(p_number text) returns public.orders
language sql as $$ select * from public.orders where order_number = p_number $$;

grant usage on schema test to anon, authenticated, service_role;
grant execute on all functions in schema test to anon, authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Fixtures
-- -----------------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 'admin@movilmar.test', '{}'),
  ('00000000-0000-0000-0000-00000000000c', 'cliente@movilmar.test', '{"given_name":"Ana","family_name":"Pérez"}'),
  ('00000000-0000-0000-0000-00000000000d', 'otro@movilmar.test', '{}');

insert into public.user_roles (user_id, role)
values ('00000000-0000-0000-0000-00000000000a', 'admin');

insert into public.categories (id, name, slug)
values ('10000000-0000-0000-0000-000000000001', 'Fundas', 'fundas');

insert into public.products (id, category_id, name, slug, option1_name, is_active) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001',
   'Funda silicona iPhone 15', 'funda-silicona-iphone-15', 'Color', true),
  ('20000000-0000-0000-0000-000000000002', null, 'Producto borrador', 'producto-borrador', null, false);

insert into public.product_variants (product_id, sku, option1_value, price_ars_cents, sale_price_ars_cents) values
  ('20000000-0000-0000-0000-000000000001', 'FUN-IP15-NEG', 'Negro', 1500000, 1200000),
  ('20000000-0000-0000-0000-000000000001', 'FUN-IP15-AZU', 'Azul', 1500000, null),
  ('20000000-0000-0000-0000-000000000002', 'BORRADOR-1', null, 100000, null);

do $$ begin
  perform test.assert(
    (select first_name from public.profiles where id = '00000000-0000-0000-0000-00000000000c') = 'Ana',
    'profile is created from auth user metadata');
end $$;

-- -----------------------------------------------------------------------------
-- Inventory guards
-- -----------------------------------------------------------------------------
do $$ begin
  perform test.expect_error(
    $q$update public.product_variants set stock_on_hand = 10 where sku = 'FUN-IP15-NEG'$q$,
    'P0001', 'stock cannot be edited directly, even by the owner role');
  perform test.expect_error(
    $q$insert into public.product_variants (product_id, sku, price_ars_cents, stock_on_hand)
       values ('20000000-0000-0000-0000-000000000002', 'X-1', 1, 5)$q$,
    'P0001', 'new variants cannot start with stock');
  perform test.expect_error(
    $q$insert into public.product_variants (product_id, sku, option1_value, price_ars_cents)
       values ('20000000-0000-0000-0000-000000000001', 'FUN-DUP', 'Negro', 1)$q$,
    '23505', 'duplicate option combination is rejected');
  perform test.expect_error(
    $q$insert into public.product_variants (product_id, sku, price_ars_cents, sale_price_ars_cents)
       values ('20000000-0000-0000-0000-000000000002', 'X-2', 100, 200)$q$,
    '23514', 'sale price must be lower than price');
end $$;

-- Non-admin cannot record movements.
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000c';
do $$ begin
  perform test.expect_error(
    $q$select public.admin_record_stock_movement((select id from public.product_variants where sku = 'FUN-IP15-AZU'), 'restock', 5)$q$,
    '42501', 'customers cannot move stock');
end $$;
rollback;

-- Admin loads initial stock.
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
select public.admin_record_stock_movement(id, 'initial', 5, 'Carga inicial')
from public.product_variants where sku in ('FUN-IP15-NEG', 'FUN-IP15-AZU');
do $$ begin
  perform test.expect_error(
    $q$select public.admin_record_stock_movement((select id from public.product_variants where sku = 'FUN-IP15-NEG'), 'adjustment', -1)$q$,
    '22023', 'adjustments require a reason');
  perform test.expect_error(
    $q$select public.admin_record_stock_movement((select id from public.product_variants where sku = 'FUN-IP15-NEG'), 'loss', 50, 'rotura')$q$,
    'P0001', 'stock cannot go negative');
end $$;
commit;

do $$ begin
  perform test.assert((test.variant('FUN-IP15-NEG')).stock_on_hand = 5, 'initial stock applied');
  perform test.assert(
    (select count(*) from public.inventory_movements where movement_type = 'initial') = 2,
    'initial movements recorded');
  perform test.assert(
    (select count(*) from public.admin_audit_log where action = 'stock.initial') = 2,
    'stock changes are audited');
  perform test.expect_error(
    $q$delete from public.inventory_movements$q$, 'P0001', 'movements are append-only');
end $$;

-- -----------------------------------------------------------------------------
-- Checkout permissions and validation
-- -----------------------------------------------------------------------------
begin;
set local role anon;
do $$ begin
  perform test.expect_error(
    $q$select * from public.checkout_create_order(null, repeat('a', 64), '{}'::jsonb, '[]'::jsonb, 'mercadopago', 'pickup')$q$,
    '42501', 'anon cannot call checkout directly');
end $$;
rollback;

begin;
set local role service_role;
do $$
declare
  v_customer jsonb := '{"first_name":"Ana","last_name":"Pérez","email":"ANA@Example.com ","phone":"1155556666"}';
  v_neg uuid := (test.variant('FUN-IP15-NEG')).id;
  v_azu uuid := (test.variant('FUN-IP15-AZU')).id;
  v_draft uuid := (test.variant('BORRADOR-1')).id;
begin
  perform test.expect_error(format(
    $q$select * from public.checkout_create_order(null, repeat('a', 64), %L, %L, 'mercadopago', 'pickup')$q$,
    v_customer, jsonb_build_array(jsonb_build_object('variant_id', v_neg, 'quantity', 6))),
    'P0001', 'cannot reserve more than available');

  perform test.expect_error(format(
    $q$select * from public.checkout_create_order(null, repeat('a', 64), %L, %L, 'mercadopago', 'pickup')$q$,
    v_customer, jsonb_build_array(jsonb_build_object('variant_id', v_draft, 'quantity', 1))),
    'P0001', 'inactive products cannot be bought');

  perform test.expect_error(format(
    $q$select * from public.checkout_create_order(null, repeat('a', 64), %L, %L, 'cash_on_pickup', 'shipping', '{"street":"x"}')$q$,
    v_customer, jsonb_build_array(jsonb_build_object('variant_id', v_azu, 'quantity', 1))),
    '23514', 'cash is only allowed with pickup');

  perform test.expect_error(format(
    $q$select * from public.checkout_create_order(null, repeat('a', 64), %L, %L, 'mercadopago', 'shipping')$q$,
    v_customer, jsonb_build_array(jsonb_build_object('variant_id', v_azu, 'quantity', 1))),
    '23514', 'shipping requires an address');

  perform test.expect_error(format(
    $q$select * from public.checkout_create_order(null, repeat('a', 64), %L, %L, 'mercadopago', 'pickup')$q$,
    v_customer, jsonb_build_array(jsonb_build_object('variant_id', v_azu, 'quantity', 0))),
    '22023', 'quantity must be positive');

  perform test.assert((test.variant('FUN-IP15-NEG')).stock_reserved = 0, 'failed checkouts reserve nothing');
end $$;
rollback;

-- -----------------------------------------------------------------------------
-- Order A: Mercado Pago, approved via webhook (+ replay)
-- -----------------------------------------------------------------------------
begin;
set local role service_role;
create temporary table t_order_a as
select * from public.checkout_create_order(
  '00000000-0000-0000-0000-00000000000c', repeat('b', 64),
  '{"first_name":"Ana","last_name":"Pérez","email":"ANA@Example.com ","phone":"1155556666"}',
  jsonb_build_array(
    jsonb_build_object('variant_id', (test.variant('FUN-IP15-NEG')).id, 'quantity', 1),
    jsonb_build_object('variant_id', (test.variant('FUN-IP15-NEG')).id, 'quantity', 1)),
  'mercadopago', 'pickup');
do $$
declare v public.orders := test.order_by_number((select order_number from t_order_a));
begin
  perform test.assert(v.total_ars_cents = 2400000, 'total uses sale price and aggregated quantity (2 x 12.000)');
  perform test.assert(v.customer_email = 'ana@example.com', 'email is normalized');
  perform test.assert((select count(*) from public.order_items where order_id = v.id) = 1, 'duplicate lines merged');
  perform test.assert((select variant_label_snapshot from public.order_items where order_id = v.id) = 'Negro', 'variant label snapshot');
  perform test.assert((test.variant('FUN-IP15-NEG')).stock_reserved = 2, 'stock reserved');
  perform test.assert((test.variant('FUN-IP15-NEG')).stock_on_hand = 5, 'on hand untouched by reservation');
end $$;

select public.payments_apply_mercadopago(
  (select order_id from t_order_a), 'mp-1001', 'approved', 'accredited', 2400000, '{"id":"mp-1001"}');
-- Replayed notification must be a no-op.
select public.payments_apply_mercadopago(
  (select order_id from t_order_a), 'mp-1001', 'approved', 'accredited', 2400000, '{"id":"mp-1001"}');

do $$
declare v public.orders := test.order_by_number((select order_number from t_order_a));
begin
  perform test.assert(v.order_status = 'confirmed' and v.payment_status = 'approved', 'order confirmed by approved payment');
  perform test.assert((test.variant('FUN-IP15-NEG')).stock_on_hand = 3, 'stock decremented once');
  perform test.assert((test.variant('FUN-IP15-NEG')).stock_reserved = 0, 'reservation consumed');
  perform test.assert(
    (select count(*) from public.inventory_movements where reference_id = v.order_number and movement_type = 'online_sale') = 1,
    'exactly one sale movement despite replay');
  perform test.assert((select count(*) from public.payments where order_id = v.id) = 1, 'payment stored once');
  perform test.assert(
    (select count(*) from public.order_status_history where order_id = v.id) = 3,
    'history: created, payment approved, order confirmed');
end $$;
commit;

-- Customer RLS on order A
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000c';
do $$ begin
  perform test.assert((select count(*) from public.orders) = 1, 'customer sees own order');
  perform test.assert((select count(*) from public.order_items) = 1, 'customer sees own items');
  perform test.assert((select count(*) from public.payments) = 0, 'customer cannot read payments table');
  perform test.expect_error(
    $q$update public.orders set order_status = 'delivered'$q$, '42501', 'customer cannot update orders');
  perform test.expect_error(
    $q$insert into public.orders (access_token_hash) values (repeat('c', 64))$q$, '42501', 'customer cannot insert orders');
end $$;
rollback;

begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000d';
do $$ begin
  perform test.assert((select count(*) from public.orders) = 0, 'other customers cannot see the order');
end $$;
rollback;

begin;
set local role anon;
do $$ begin
  perform test.assert((select count(*) from public.orders) = 0, 'anon sees no orders')
  ;
exception when insufficient_privilege then
  null; -- no grant at all is also acceptable
end $$;
do $$ begin
  perform test.assert((select count(*) from public.products) = 1, 'anon sees only published products');
  perform test.assert((select count(*) from public.product_variants) = 2, 'anon sees only variants of published products');
end $$;
rollback;

-- -----------------------------------------------------------------------------
-- Order B: amount mismatch goes to review, not confirmation
-- -----------------------------------------------------------------------------
begin;
set local role service_role;
create temporary table t_order_b as
select * from public.checkout_create_order(
  null, repeat('d', 64),
  '{"first_name":"Juan","last_name":"Gómez","email":"juan@example.com","phone":"1144443333"}',
  jsonb_build_array(jsonb_build_object('variant_id', (test.variant('FUN-IP15-AZU')).id, 'quantity', 1)),
  'mercadopago', 'shipping', '{"street":"Av. Siempre Viva","number":"742"}');
select public.payments_apply_mercadopago((select order_id from t_order_b), 'mp-2001', 'approved', 'accredited', 100, '{}');
do $$
declare v public.orders := test.order_by_number((select order_number from t_order_b));
begin
  perform test.assert(v.order_status = 'pending' and v.payment_status = 'pending', 'mismatched amount does not confirm');
  perform test.assert(v.requires_review, 'mismatched amount flagged for review');
  perform test.assert(v.user_id is null, 'guest order has no user');
end $$;
rollback;

-- -----------------------------------------------------------------------------
-- Order C: reservation expires; late approval with and without stock
-- -----------------------------------------------------------------------------
begin;
set local role service_role;
create temporary table t_order_c as
select * from public.checkout_create_order(
  null, repeat('e', 64),
  '{"first_name":"Lía","last_name":"Sosa","email":"lia@example.com","phone":"1133332222"}',
  jsonb_build_array(jsonb_build_object('variant_id', (test.variant('FUN-IP15-AZU')).id, 'quantity', 5)),
  'mercadopago', 'pickup');
reset role;
-- Simulate the passage of time.
select set_config('app.order_change', 'on', true);
update public.orders set reservation_expires_at = now() - interval '1 minute'
where id = (select order_id from t_order_c);
select set_config('app.order_change', 'off', true);
set local role service_role;

do $$ begin
  perform test.assert(public.expire_stale_reservations() = 1, 'one stale order expired');
  perform test.assert((test.order_by_number((select order_number from t_order_c))).order_status = 'expired', 'order expired');
  perform test.assert((test.variant('FUN-IP15-AZU')).stock_reserved = 0, 'expired reservation released');
  perform test.assert(public.expire_stale_reservations() = 0, 'expiry is idempotent');
end $$;

-- Late approval while stock is still there -> confirmed.
select public.payments_apply_mercadopago((select order_id from t_order_c), 'mp-3001', 'approved', 'accredited', 7500000, '{}');
do $$
declare v public.orders := test.order_by_number((select order_number from t_order_c));
begin
  perform test.assert(v.order_status = 'confirmed' and not v.requires_review, 'late approval with stock confirms');
  perform test.assert((test.variant('FUN-IP15-AZU')).stock_on_hand = 0, 'late approval decremented stock');
end $$;
rollback;

begin;
set local role service_role;
create temporary table t_order_d as
select * from public.checkout_create_order(
  null, repeat('f', 64),
  '{"first_name":"Leo","last_name":"Paz","email":"leo@example.com","phone":"1122221111"}',
  jsonb_build_array(jsonb_build_object('variant_id', (test.variant('FUN-IP15-AZU')).id, 'quantity', 4)),
  'mercadopago', 'pickup');
reset role;
select set_config('app.order_change', 'on', true);
update public.orders set reservation_expires_at = now() - interval '1 minute'
where id = (select order_id from t_order_d);
select set_config('app.order_change', 'off', true);
set local role service_role;
select public.expire_stale_reservations();

-- Someone else buys 3 of the 5 units in the meantime.
create temporary table t_order_e as
select * from public.checkout_create_order(
  null, repeat('0', 64),
  '{"first_name":"Eva","last_name":"Ruiz","email":"eva@example.com","phone":"1111110000"}',
  jsonb_build_array(jsonb_build_object('variant_id', (test.variant('FUN-IP15-AZU')).id, 'quantity', 3)),
  'bank_transfer', 'pickup');

select public.payments_apply_mercadopago((select order_id from t_order_d), 'mp-4001', 'approved', 'accredited', 6000000, '{}');
do $$
declare v public.orders := test.order_by_number((select order_number from t_order_d));
begin
  perform test.assert(v.order_status = 'expired', 'late approval without stock stays expired');
  perform test.assert(v.payment_status = 'approved', 'payment is recorded as approved');
  perform test.assert(v.requires_review, 'late approval without stock flagged for refund');
  perform test.assert((test.variant('FUN-IP15-AZU')).stock_on_hand = 5, 'no units sold that do not exist');
  perform test.assert((test.variant('FUN-IP15-AZU')).stock_reserved = 3, 'other order reservation untouched');
end $$;
rollback;

-- -----------------------------------------------------------------------------
-- Order F: bank transfer confirmed by admin, then cancelled -> stock returns
-- -----------------------------------------------------------------------------
begin;
set local role service_role;
create temporary table t_order_f as
select * from public.checkout_create_order(
  '00000000-0000-0000-0000-00000000000c', repeat('1', 64),
  '{"first_name":"Ana","last_name":"Pérez","email":"ana@example.com","phone":"1155556666"}',
  jsonb_build_array(jsonb_build_object('variant_id', (test.variant('FUN-IP15-AZU')).id, 'quantity', 2)),
  'bank_transfer', 'pickup');
grant select on t_order_f to authenticated;
commit;

begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
do $$
declare v_id uuid := (select order_id from t_order_f);
begin
  perform test.expect_error(format(
    $q$select public.admin_update_order_status(%L, 'confirmed')$q$, v_id),
    'P0001', 'transfer orders cannot be confirmed without payment');
  perform public.admin_confirm_manual_payment(v_id, 'Transferencia recibida');
  perform public.admin_confirm_manual_payment(v_id, 'doble clic');
  perform test.assert((test.variant('FUN-IP15-AZU')).stock_on_hand = 3, 'manual payment converts reservation once');
  perform test.assert((select count(*) from public.payments where order_id = v_id) = 1, 'manual payment idempotent');

  perform test.expect_error(format(
    $q$select public.admin_update_order_status(%L, 'shipped')$q$, v_id),
    'P0001', 'pickup orders cannot be shipped');
  perform test.expect_error(format(
    $q$select public.admin_update_order_status(%L, 'delivered')$q$, v_id),
    'P0001', 'cannot skip states');

  perform public.admin_update_order_status(v_id, 'cancelled', 'Cliente se arrepintió');
  perform test.assert((test.variant('FUN-IP15-AZU')).stock_on_hand = 5, 'cancelled order returns stock');
  perform test.assert(
    (select status from public.stock_reservations where order_id = v_id) = 'returned',
    'reservation marked returned');

  perform test.expect_error(format(
    $q$select public.admin_update_order_status(%L, 'confirmed')$q$, v_id),
    'P0001', 'cancelled is terminal');

  perform public.admin_mark_payment_refunded(v_id, 'Devolución por transferencia');
  perform test.assert(
    (select payment_status from public.orders where id = v_id) = 'refunded', 'refund recorded');

  -- Admin may edit notes directly, but never statuses.
  update public.orders set admin_notes = 'Llamar antes' where id = v_id;
  perform test.expect_error(format(
    $q$update public.orders set order_status = 'pending' where id = %L$q$, v_id),
    '42501', 'admin cannot update status columns directly');
end $$;
commit;

-- -----------------------------------------------------------------------------
-- Order G: cash on pickup confirmed before payment, full pickup flow
-- -----------------------------------------------------------------------------
begin;
set local role service_role;
create temporary table t_order_g as
select * from public.checkout_create_order(
  null, repeat('2', 64),
  '{"first_name":"Tom","last_name":"Díaz","email":"tom@example.com","phone":"1199998888"}',
  jsonb_build_array(jsonb_build_object('variant_id', (test.variant('FUN-IP15-NEG')).id, 'quantity', 1)),
  'cash_on_pickup', 'pickup');
grant select on t_order_g to authenticated;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
do $$
declare v_id uuid := (select order_id from t_order_g);
begin
  perform public.admin_update_order_status(v_id, 'confirmed');
  perform public.admin_update_order_status(v_id, 'preparing');
  perform public.admin_update_order_status(v_id, 'ready_for_pickup');
  perform public.admin_confirm_manual_payment(v_id, 'Cobrado en efectivo');
  perform public.admin_update_order_status(v_id, 'delivered');
  perform test.assert(
    (select order_status = 'delivered' and payment_status = 'approved' from public.orders where id = v_id),
    'cash pickup flow completes');
  perform test.assert((test.variant('FUN-IP15-NEG')).stock_on_hand = 2, 'cash order sold one unit');
  perform test.assert(
    (select count(*) from public.payments where order_id = v_id and provider = 'cash') = 1,
    'cash payment recorded');
end $$;
rollback;

-- Customer cannot call admin RPCs.
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000c';
do $$ begin
  perform test.expect_error(format(
    $q$select public.admin_confirm_manual_payment(%L)$q$, (select order_id from t_order_f)),
    '42501', 'customer cannot confirm payments');
end $$;
rollback;

-- Storage policies exist (behavior is verified against Supabase).
do $$ begin
  perform test.assert(
    (select count(*) from pg_policies where schemaname = 'storage' and tablename = 'objects') = 4,
    'storage policies installed (admin select, insert, update, delete)');
  perform test.assert(
    not exists (
      select 1 from pg_tables t
      where t.schemaname = 'public' and not t.rowsecurity
    ),
    'every public table has RLS enabled');
end $$;

\echo 'commerce.test.sql: all assertions passed'
