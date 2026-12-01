-- =============================================================================
-- Mercado Pago edge cases. Run with `pnpm test:db`.
-- =============================================================================
\set ON_ERROR_STOP 1
set client_min_messages = warning;

begin;

create schema test_pe;
create function test_pe.assert(p_condition boolean, p_message text) returns void
language plpgsql as $$
begin
  if p_condition is not true then raise exception 'ASSERTION FAILED: %', p_message; end if;
end;
$$;
grant usage on schema test_pe to service_role;
grant execute on all functions in schema test_pe to service_role;

insert into public.products (id, name, slug, is_active)
values ('9e000000-0000-0000-0000-000000000001', 'Cargador pe', 'cargador-pe', true);
select set_config('app.stock_change', 'on', true);
insert into public.product_variants (id, product_id, sku, price_ars_cents, stock_on_hand)
values ('9e100000-0000-0000-0000-000000000001', '9e000000-0000-0000-0000-000000000001', 'PE-1', 5000, 10);
select set_config('app.stock_change', 'off', true);
update public.store_settings set mercadopago_enabled = true;

create function test_pe.new_order(p_tag text) returns uuid
language sql as $$
  select order_id from public.checkout_create_order(
    null, md5(p_tag) || md5(p_tag || '2'),
    '{"first_name":"P","last_name":"E","email":"pe@movilmar.test","phone":"1144445555"}',
    '[{"variant_id":"9e100000-0000-0000-0000-000000000001","quantity":1}]', 'mercadopago', 'pickup');
$$;
grant execute on function test_pe.new_order(text) to service_role;

set local role service_role;

-- ---------------------------------------------------------------------------
-- 1. The customer pays twice (two tabs): the second approval must not go
--    unnoticed, and stock is taken once.
-- ---------------------------------------------------------------------------
create temp table pe on commit drop as select test_pe.new_order('double') as id;

select public.payments_apply_mercadopago((select id from pe), 'pe-1', 'approved', 'accredited', 5000, '{}');
select test_pe.assert(
  (select order_status = 'confirmed' and not requires_review from public.orders where id = (select id from pe)),
  'first approval confirms the order');

-- A replay of the same payment is not a duplicate.
select public.payments_apply_mercadopago((select id from pe), 'pe-1', 'approved', 'accredited', 5000, '{}');
select test_pe.assert(
  (select not requires_review from public.orders where id = (select id from pe)),
  'replaying the same payment is not flagged');

select public.payments_apply_mercadopago((select id from pe), 'pe-2', 'approved', 'accredited', 5000, '{}');
select test_pe.assert(
  (select requires_review and review_reason like '%duplicado%' from public.orders where id = (select id from pe)),
  'a second approved payment flags the order for a refund');
select test_pe.assert(
  (select stock_on_hand from public.product_variants where sku = 'PE-1') = 9,
  'stock is taken once despite two payments');

-- ---------------------------------------------------------------------------
-- 2. Refunding the duplicate keeps the order paid.
-- ---------------------------------------------------------------------------
reset role;
select set_config('app.order_change', 'on', true);
update public.orders set requires_review = false, review_reason = null where id = (select id from pe);
select set_config('app.order_change', 'off', true);
set local role service_role;

select public.payments_apply_mercadopago((select id from pe), 'pe-2', 'refunded', 'refunded', 5000, '{}');
select test_pe.assert(
  (select payment_status = 'approved' and order_status = 'confirmed' and not requires_review
   from public.orders where id = (select id from pe)),
  'refunding the duplicate payment leaves the order paid and confirmed');

-- Refunding the remaining payment does mark it refunded and asks for review.
select public.payments_apply_mercadopago((select id from pe), 'pe-1', 'refunded', 'refunded', 5000, '{}');
select test_pe.assert(
  (select payment_status = 'refunded' and requires_review from public.orders where id = (select id from pe)),
  'refunding the only valid payment marks the order refunded');

-- ---------------------------------------------------------------------------
-- 3. A chargeback is treated like a refund.
-- ---------------------------------------------------------------------------
create temp table pe2 on commit drop as select test_pe.new_order('chargeback') as id;
select public.payments_apply_mercadopago((select id from pe2), 'pe-3', 'approved', 'accredited', 5000, '{}');
select public.payments_apply_mercadopago((select id from pe2), 'pe-3', 'charged_back', 'reimbursed', 5000, '{}');
select test_pe.assert(
  (select payment_status = 'refunded' and requires_review and review_reason like '%contracargo%'
   from public.orders where id = (select id from pe2)),
  'a chargeback marks the order refunded and asks for review');

-- ---------------------------------------------------------------------------
-- 4. A rejection after the approval (of another attempt) changes nothing.
-- ---------------------------------------------------------------------------
create temp table pe3 on commit drop as select test_pe.new_order('reject-after') as id;
select public.payments_apply_mercadopago((select id from pe3), 'pe-4', 'approved', 'accredited', 5000, '{}');
select public.payments_apply_mercadopago((select id from pe3), 'pe-5', 'rejected', 'cc_rejected_other_reason', 5000, '{}');
select test_pe.assert(
  (select payment_status = 'approved' and order_status = 'confirmed' and not requires_review
   from public.orders where id = (select id from pe3)),
  'a rejected extra attempt does not undo an approved payment');

-- ---------------------------------------------------------------------------
-- 5. Payments for unknown or non-Mercado Pago orders are refused.
-- ---------------------------------------------------------------------------
do $$ begin
  perform public.payments_apply_mercadopago(gen_random_uuid(), 'pe-6', 'approved', 'accredited', 5000, '{}');
  raise exception 'ASSERTION FAILED (no error): unknown order';
exception when no_data_found then null;
end $$;

reset role;
rollback;

\echo 'payments_edge.test.sql: all assertions passed'
