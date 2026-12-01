-- =============================================================================
-- Sales report. Run with `pnpm test:db`. Rolled back at the end.
-- =============================================================================
\set ON_ERROR_STOP 1
set client_min_messages = warning;

begin;

create schema test_rep;
create function test_rep.assert(p_condition boolean, p_message text) returns void
language plpgsql as $$
begin
  if p_condition is not true then raise exception 'ASSERTION FAILED: %', p_message; end if;
end;
$$;
grant usage on schema test_rep to anon, authenticated, service_role;
grant execute on all functions in schema test_rep to anon, authenticated, service_role;
create table test_rep.o (k text primary key, id uuid);
grant all on test_rep.o to service_role, authenticated;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000e9', 'admin-rep@movilmar.test'),
  ('00000000-0000-0000-0000-0000000000ea', 'cliente-rep@movilmar.test');
insert into public.user_roles (user_id, role) values ('00000000-0000-0000-0000-0000000000e9', 'admin');
insert into public.products (id, name, slug, is_active) values
  ('e9000000-0000-0000-0000-000000000001', 'Funda reporte', 'funda-reporte', true),
  ('e9000000-0000-0000-0000-000000000002', 'Cable reporte', 'cable-reporte', true);
select set_config('app.stock_change', 'on', true);
insert into public.product_variants (id, product_id, sku, price_ars_cents, stock_on_hand) values
  ('e9100000-0000-0000-0000-000000000001', 'e9000000-0000-0000-0000-000000000001', 'REP-F', 100000, 50),
  ('e9100000-0000-0000-0000-000000000002', 'e9000000-0000-0000-0000-000000000002', 'REP-C', 30000, 50);
select set_config('app.stock_change', 'off', true);

-- Other test files may leave orders behind: compare against a baseline.
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000e9', true);
create temp table r0 on commit drop as
  select public.admin_sales_report(
    (now() at time zone 'America/Argentina/Buenos_Aires')::date - 6,
    (now() at time zone 'America/Argentina/Buenos_Aires')::date) as j;
reset role;

set local role service_role;
insert into test_rep.o select 'a', order_id from public.checkout_create_order(null, repeat('1', 64),
  '{"first_name":"A","last_name":"A","email":"a@example.com","phone":"1144445555"}',
  '[{"variant_id":"e9100000-0000-0000-0000-000000000001","quantity":2},{"variant_id":"e9100000-0000-0000-0000-000000000002","quantity":1}]',
  'cash_on_pickup', 'pickup');
insert into test_rep.o select 'b', order_id from public.checkout_create_order(null, repeat('2', 64),
  '{"first_name":"B","last_name":"B","email":"b@example.com","phone":"1144445555"}',
  '[{"variant_id":"e9100000-0000-0000-0000-000000000002","quantity":3}]', 'bank_transfer', 'pickup');
insert into test_rep.o select 'c', order_id from public.checkout_create_order(null, repeat('3', 64),
  '{"first_name":"C","last_name":"C","email":"c@example.com","phone":"1144445555"}',
  '[{"variant_id":"e9100000-0000-0000-0000-000000000001","quantity":1}]', 'bank_transfer', 'pickup');
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000e9', true);
-- a: paid (cash). b: paid then refunded. c: left unpaid.
select public.admin_confirm_manual_payment((select id from test_rep.o where k = 'a'), null);
select public.admin_confirm_manual_payment((select id from test_rep.o where k = 'b'), null);
select public.admin_mark_payment_refunded((select id from test_rep.o where k = 'b'), 'devuelto');

create temp table r on commit drop as
  select public.admin_sales_report(
    (now() at time zone 'America/Argentina/Buenos_Aires')::date - 6,
    (now() at time zone 'America/Argentina/Buenos_Aires')::date) as j;

create temp table d on commit drop as
  select (r.j -> 'totals' ->> k)::bigint - (r0.j -> 'totals' ->> k)::bigint as delta, k
  from r, r0, unnest(array['revenue_cents','paid_orders','placed_orders','refunded_orders','units']) k;

select test_rep.assert((select delta from d where k = 'revenue_cents') = 230000,
  'revenue counts only approved payments (refunded and unpaid excluded)');
select test_rep.assert((select delta from d where k = 'paid_orders') = 1, 'one more paid order');
select test_rep.assert((select delta from d where k = 'placed_orders') = 3, 'all placed orders counted');
select test_rep.assert((select delta from d where k = 'refunded_orders') = 1, 'refund counted');
select test_rep.assert((select delta from d where k = 'units') = 3, 'units of paid orders only');
select test_rep.assert((select jsonb_array_length(j -> 'by_day') from r) = 7, 'one row per day, including empty days');
select test_rep.assert(
  (select (e ->> 'units')::int from r, jsonb_array_elements(j -> 'top_products') e where e ->> 'name' = 'Funda reporte') = 2,
  'top products count units of paid orders');
select test_rep.assert(
  not exists (select 1 from r, jsonb_array_elements(j -> 'top_products') e
              where e ->> 'name' = 'Cable reporte' and (e ->> 'units')::int > 1),
  'units from refunded orders are not counted as sold');

do $$
begin
  perform public.admin_sales_report('2026-01-01', '2027-06-01');
  raise exception 'ASSERTION FAILED: accepted a range over 366 days';
exception when sqlstate '22023' then null;
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000ea', true);
do $$
begin
  perform public.admin_sales_report(current_date, current_date);
  raise exception 'ASSERTION FAILED: customer read the sales report';
exception when insufficient_privilege then null;
end $$;
reset role;

\echo sales_report.test.sql: all assertions passed
rollback;
