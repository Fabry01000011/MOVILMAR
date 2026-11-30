-- =============================================================================
-- Admin product editing tests. Run with `pnpm test:db`.
-- Runs inside one transaction that is rolled back at the end.
-- =============================================================================
\set ON_ERROR_STOP 1
set client_min_messages = warning;

begin;

create schema test_prod;

create function test_prod.assert(p_condition boolean, p_message text) returns void
language plpgsql as $$
begin
  if p_condition is not true then
    raise exception 'ASSERTION FAILED: %', p_message;
  end if;
end;
$$;

-- Runs p_sql and asserts it fails with p_state.
create function test_prod.expect_error(p_sql text, p_state text, p_message text) returns void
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

grant usage on schema test_prod to anon, authenticated;
grant execute on all functions in schema test_prod to anon, authenticated;
create table test_prod.ids (k text primary key, id uuid);
grant all on test_prod.ids to authenticated;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000f1', 'admin-prod@movilmar.test'),
  ('00000000-0000-0000-0000-0000000000f2', 'cliente-prod@movilmar.test');
insert into public.user_roles (user_id, role) values
  ('00000000-0000-0000-0000-0000000000f1', 'admin');

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000f1', true);

-- -----------------------------------------------------------------------------
-- Create: product + 2 variants, one with initial stock.
-- -----------------------------------------------------------------------------
insert into test_prod.ids values ('p1', public.admin_save_product(
  '{"name":"  Funda Test  ","slug":"funda-test","option1_name":"Color","is_active":true}',
  '[{"sku":"FT-NEG","option1_value":"Negro","price_ars_cents":1500000,"initial_stock":5},
    {"sku":"FT-ROJ","option1_value":"Rojo","price_ars_cents":1500000,"sale_price_ars_cents":1200000}]'));

select test_prod.assert(
  (select name from public.products where id = (select id from test_prod.ids where k = 'p1')) = 'Funda Test',
  'name is trimmed');
select test_prod.assert(
  (select stock_on_hand from public.product_variants where sku = 'FT-NEG') = 5,
  'initial stock is applied');
select test_prod.assert(
  (select count(*) from public.inventory_movements m join public.product_variants v on v.id = m.variant_id
   where v.sku = 'FT-NEG' and m.movement_type = 'initial' and m.quantity_delta = 5) = 1,
  'initial stock is an audited movement');
select test_prod.assert(
  (select stock_on_hand from public.product_variants where sku = 'FT-ROJ') = 0,
  'variants without initial stock start at zero');
select test_prod.assert(
  exists (select 1 from public.admin_audit_log where action = 'product.create'
          and entity_id = (select id from test_prod.ids where k = 'p1')::text),
  'creation is audited');

-- -----------------------------------------------------------------------------
-- Validation.
-- -----------------------------------------------------------------------------
select test_prod.expect_error($$
  select public.admin_save_product('{"name":"X","slug":"x-sin-color","option1_name":"Color"}',
    '[{"sku":"X-1","price_ars_cents":100}]')$$,
  '22023', 'a variant without a value for a defined option is rejected');
select test_prod.expect_error($$
  select public.admin_save_product('{"name":"X","slug":"x-de-mas"}',
    '[{"sku":"X-2","option1_value":"Rojo","price_ars_cents":100}]')$$,
  '22023', 'a variant with a value for an undefined option is rejected');
select test_prod.expect_error($$
  select public.admin_save_product('{"name":"X","slug":"x-vacio"}', '[]')$$,
  '22023', 'a product needs at least one variant');
select test_prod.expect_error($$
  select public.admin_save_product('{"name":"X","slug":"funda-test"}',
    '[{"sku":"X-3","price_ars_cents":100}]')$$,
  '23505', 'duplicate slug is rejected');
select test_prod.expect_error($$
  select public.admin_save_product('{"name":"X","slug":"x-oferta"}',
    '[{"sku":"X-4","price_ars_cents":100,"sale_price_ars_cents":100}]')$$,
  '23514', 'sale price must be lower than the price');
select test_prod.expect_error($$
  select public.admin_save_product('{"name":"X","slug":"x-stock-neg"}',
    '[{"sku":"X-5","price_ars_cents":100,"initial_stock":-1}]')$$,
  '22023', 'negative initial stock is rejected');
select test_prod.assert(
  not exists (select 1 from public.products where slug like 'x-%'),
  'failed saves leave nothing behind');

-- -----------------------------------------------------------------------------
-- Update: price change audited; removed variants deleted or deactivated.
-- -----------------------------------------------------------------------------
insert into test_prod.ids
  select 'neg', id from public.product_variants where sku = 'FT-NEG';

select public.admin_save_product(
  jsonb_build_object('id', (select id from test_prod.ids where k = 'p1'),
    'name', 'Funda Test', 'slug', 'funda-test', 'option1_name', 'Color', 'is_active', true),
  '[{"sku":"FT-AZU","option1_value":"Azul","price_ars_cents":1600000}]'::jsonb
    || jsonb_build_array(jsonb_build_object(
      'id', (select id from test_prod.ids where k = 'neg'), 'sku', 'FT-NEG',
      'option1_value', 'Negro', 'price_ars_cents', 1800000)));

select test_prod.assert(
  (select price_ars_cents from public.product_variants where sku = 'FT-NEG') = 1800000,
  'price is updated');
select test_prod.assert(
  (select stock_on_hand from public.product_variants where sku = 'FT-NEG') = 5,
  'saving the product never touches stock');
select test_prod.assert(
  not exists (select 1 from public.product_variants where sku = 'FT-ROJ'),
  'a removed variant without history is deleted');
select test_prod.assert(
  exists (select 1 from public.product_variants where sku = 'FT-AZU'),
  'a new variant is added on update');
select test_prod.assert(
  (select (details -> 'price_changes' -> 0 ->> 'price_after')::bigint
   from public.admin_audit_log where action = 'product.update'
   order by id desc limit 1) = 1800000,
  'price changes are written to the audit log');

-- Dropping the variant that has stock history only deactivates it.
select public.admin_save_product(
  jsonb_build_object('id', (select id from test_prod.ids where k = 'p1'),
    'name', 'Funda Test', 'slug', 'funda-test', 'option1_name', 'Color'),
  '[]'::jsonb || jsonb_build_array(jsonb_build_object(
    'id', (select id from public.product_variants where sku = 'FT-AZU'), 'sku', 'FT-AZU',
    'option1_value', 'Azul', 'price_ars_cents', 1600000)));
select test_prod.assert(
  (select is_active from public.product_variants where sku = 'FT-NEG') = false,
  'a removed variant with stock history is deactivated, not deleted');

-- A variant id from another product cannot be hijacked.
insert into test_prod.ids values ('p2', public.admin_save_product(
  '{"name":"Otro","slug":"otro-test"}', '[{"sku":"OT-1","price_ars_cents":100}]'));
select test_prod.expect_error(format($$
  select public.admin_save_product('{"id":"%s","name":"Otro","slug":"otro-test"}',
    '[{"id":"%s","sku":"OT-1","price_ars_cents":100}]')$$,
  (select id from test_prod.ids where k = 'p2'),
  (select id from test_prod.ids where k = 'neg')),
  'P0002', 'variants of another product are rejected');

-- -----------------------------------------------------------------------------
-- Delete.
-- -----------------------------------------------------------------------------
select test_prod.expect_error(format(
  $$select public.admin_delete_product('%s')$$, (select id from test_prod.ids where k = 'p1')),
  'P0001', 'products with stock history cannot be deleted');

insert into public.product_images (product_id, storage_path)
  select id, 'products/' || id || '/00000000-0000-0000-0000-000000000001.webp'
  from test_prod.ids where k = 'p2';
select test_prod.assert(
  cardinality(public.admin_delete_product((select id from test_prod.ids where k = 'p2'))) = 1,
  'delete returns the image paths to remove from storage');
select test_prod.assert(
  not exists (select 1 from public.products where slug = 'otro-test'),
  'a product without history is deleted');

-- -----------------------------------------------------------------------------
-- Permissions.
-- -----------------------------------------------------------------------------
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000f2', true);
select test_prod.expect_error($$
  select public.admin_save_product('{"name":"Hack","slug":"hack"}', '[{"sku":"H-1","price_ars_cents":1}]')$$,
  '42501', 'customers cannot save products');
select test_prod.expect_error(format(
  $$select public.admin_delete_product('%s')$$, (select id from test_prod.ids where k = 'p1')),
  '42501', 'customers cannot delete products');

reset role;
set local role anon;
select test_prod.expect_error($$
  select public.admin_save_product('{"name":"Hack","slug":"hack"}', '[{"sku":"H-1","price_ars_cents":1}]')$$,
  '42501', 'anonymous visitors cannot call admin_save_product');

reset role;
\echo admin_products.test.sql: all assertions passed
rollback;
