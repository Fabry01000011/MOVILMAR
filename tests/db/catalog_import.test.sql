-- =============================================================================
-- CSV catalog import. Run with `pnpm test:db`. Rolled back at the end.
-- =============================================================================
\set ON_ERROR_STOP 1
set client_min_messages = warning;

begin;

create schema test_imp;
create function test_imp.assert(p_condition boolean, p_message text) returns void
language plpgsql as $$
begin
  if p_condition is not true then raise exception 'ASSERTION FAILED: %', p_message; end if;
end;
$$;
create function test_imp.expect_error(p_sql text, p_state text, p_message text) returns void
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
grant usage on schema test_imp to anon, authenticated;
grant execute on all functions in schema test_imp to anon, authenticated;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a7', 'admin-imp@movilmar.test'),
  ('00000000-0000-0000-0000-0000000000a8', 'cliente-imp@movilmar.test');
insert into public.user_roles (user_id, role) values ('00000000-0000-0000-0000-0000000000a7', 'admin');
insert into public.categories (name, slug) values ('Fundas', 'fundas');

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a7', true);

-- -----------------------------------------------------------------------------
-- First import: creates products, variants, a category and initial stock.
-- -----------------------------------------------------------------------------
select test_imp.assert(
  public.admin_import_catalog($j$[
    {"slug":"imp-funda","name":"Funda Importada","category":"FUNDAS","option_names":["Color",null,null],
     "is_active":true,
     "variants":[{"sku":"IMP-NEG","options":["Negro",null,null],"price_ars_cents":1500000,"stock":4},
                 {"sku":"IMP-ROJ","options":["Rojo",null,null],"price_ars_cents":1500000,"sale_price_ars_cents":1200000}]},
    {"slug":"imp-cable","name":"Cable Importado","category":"Cables y Cargadores","option_names":[null,null,null],
     "variants":[{"sku":"IMP-CAB","options":[null,null,null],"price_ars_cents":500000,"stock":10}]}
  ]$j$) = '{"products_created":2,"products_updated":0,"variants_created":3,"variants_updated":0,"categories_created":1,"stock_changes":2}'::jsonb,
  'first import reports what it created');

select test_imp.assert(
  (select c.slug from public.products p join public.categories c on c.id = p.category_id where p.slug = 'imp-funda') = 'fundas',
  'existing category matched by name, ignoring case');
select test_imp.assert(
  exists (select 1 from public.categories where slug = 'cables-y-cargadores'),
  'missing category is created with a slug');
select test_imp.assert(
  (select is_active from public.products where slug = 'imp-cable') = false,
  'new products without a publish value start hidden');
select test_imp.assert(
  (select stock_on_hand from public.product_variants where sku = 'IMP-NEG') = 4
  and exists (select 1 from public.inventory_movements m join public.product_variants v on v.id = m.variant_id
              where v.sku = 'IMP-NEG' and m.movement_type = 'initial' and m.reason = 'Importación CSV'),
  'initial stock is an audited movement');

-- -----------------------------------------------------------------------------
-- Re-import: updates by SKU, empty cells keep values, stock becomes a count.
-- -----------------------------------------------------------------------------
select test_imp.assert(
  (public.admin_import_catalog($j$[
    {"slug":"imp-funda","name":"Funda Importada v2","category":null,"option_names":["Color",null,null],
     "variants":[{"sku":"IMP-NEG","options":["Negro",null,null],"price_ars_cents":1600000,"stock":2}]}
  ]$j$) ->> 'variants_updated')::int = 1,
  're-import updates instead of duplicating');
select test_imp.assert(
  (select name from public.products where slug = 'imp-funda') = 'Funda Importada v2'
  and (select is_active from public.products where slug = 'imp-funda') = true
  and (select c.slug from public.products p join public.categories c on c.id = p.category_id where p.slug = 'imp-funda') = 'fundas',
  'empty cells leave publish flag and category unchanged');
select test_imp.assert(
  (select price_ars_cents from public.product_variants where sku = 'IMP-NEG') = 1600000
  and (select stock_on_hand from public.product_variants where sku = 'IMP-NEG') = 2,
  'price updated and stock set by count');
select test_imp.assert(
  exists (select 1 from public.product_variants where sku = 'IMP-ROJ'),
  'variants missing from the file are never deleted');
select test_imp.assert(
  (select sale_price_ars_cents from public.product_variants where sku = 'IMP-ROJ') = 1200000,
  'untouched variants keep their sale price');

-- -----------------------------------------------------------------------------
-- Errors roll back the whole import.
-- -----------------------------------------------------------------------------
select test_imp.expect_error($q$select public.admin_import_catalog($j$[
    {"slug":"imp-nuevo","name":"Nuevo","option_names":[null,null,null],
     "variants":[{"sku":"IMP-NUE","options":[null,null,null],"price_ars_cents":100}]},
    {"slug":"imp-otro","name":"Otro","option_names":[null,null,null],
     "variants":[{"sku":"IMP-CAB","options":[null,null,null],"price_ars_cents":100}]}
  ]$j$)$q$, '23505', 'a SKU of another product is rejected');
select test_imp.assert(
  not exists (select 1 from public.products where slug = 'imp-nuevo'),
  'a failing import saves nothing, not even the valid rows');

select test_imp.expect_error($q$select public.admin_import_catalog($j$[
    {"slug":"imp-funda","name":"Funda","option_names":["Color","Modelo",null],
     "variants":[{"sku":"IMP-NEG","options":["Negro","iPhone 15",null],"price_ars_cents":100}]}
  ]$j$)$q$, '22023', 'adding an option is rejected while other variants lack it');
select test_imp.expect_error($q$select public.admin_import_catalog($j$[
    {"slug":"imp-funda","name":"Funda","option_names":["Color",null,null],
     "variants":[{"sku":"IMP-NEG","options":[null,null,null],"price_ars_cents":100}]}
  ]$j$)$q$, '22023', 'variant values must match the option names');
select test_imp.expect_error($q$select public.admin_import_catalog('[]')$q$,
  '22023', 'empty imports are rejected');

-- -----------------------------------------------------------------------------
-- Permissions.
-- -----------------------------------------------------------------------------
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a8', true);
select test_imp.expect_error($q$select public.admin_import_catalog('[{"slug":"x","name":"x","variants":[]}]')$q$,
  '42501', 'customers cannot import');
reset role;
set local role anon;
select test_imp.expect_error($q$select public.admin_import_catalog('[{"slug":"x","name":"x","variants":[]}]')$q$,
  '42501', 'anonymous visitors cannot import');
reset role;

\echo catalog_import.test.sql: all assertions passed
rollback;
