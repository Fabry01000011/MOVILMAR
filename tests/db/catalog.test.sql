-- =============================================================================
-- Storefront catalog search tests. Run with `pnpm test:db`.
-- Everything runs inside one transaction that is rolled back at the end.
-- =============================================================================
\set ON_ERROR_STOP 1
set client_min_messages = warning;

begin;

create schema test_catalog;

create function test_catalog.assert(p_condition boolean, p_message text) returns void
language plpgsql as $$
begin
  if p_condition is not true then
    raise exception 'ASSERTION FAILED: %', p_message;
  end if;
end;
$$;

-- Product slugs returned by a search, in order.
create function test_catalog.slugs(
  p_query text default null, p_category text default null,
  p_min bigint default null, p_max bigint default null,
  p_available boolean default false, p_featured boolean default false,
  p_sort text default 'featured', p_limit int default 24, p_offset int default 0
) returns text
language sql as $$
  select coalesce(string_agg(slug, ',' order by ord), '')
  from (
    select s.slug, row_number() over () as ord
    from public.catalog_search(p_query, p_category, p_min, p_max, p_available, p_featured, p_sort, p_limit, p_offset) s
  ) x
$$;

grant usage on schema test_catalog to anon, authenticated;
grant execute on all functions in schema test_catalog to anon, authenticated;

-- -----------------------------------------------------------------------------
-- Fixtures
-- -----------------------------------------------------------------------------
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000aa', 'admin-catalogo@movilmar.test');
insert into public.user_roles (user_id, role) values
  ('00000000-0000-0000-0000-0000000000aa', 'admin');

insert into public.categories (id, parent_id, name, slug) values
  ('c0000000-0000-0000-0000-000000000001', null, 'Accesorios', 'accesorios'),
  ('c0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', 'Cargadores', 'cargadores'),
  ('c0000000-0000-0000-0000-000000000003', null, 'Audio', 'audio');

insert into public.products (id, category_id, name, slug, brand, description, option1_name, is_active, is_featured) values
  ('d0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000002',
   'Cargador Rápido 20W', 'cargador-rapido-20w', 'Apple', 'Carga veloz USB-C', null, true, true),
  ('d0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000003',
   'Auriculares Bluetooth Pro', 'auriculares-bluetooth-pro', 'Sónica', 'Cancelación de ruido', 'Color', true, false),
  ('d0000000-0000-0000-0000-000000000003', 'c0000000-0000-0000-0000-000000000001',
   'Funda Silicona 100%', 'funda-silicona', null, null, null, true, false),
  ('d0000000-0000-0000-0000-000000000004', null,
   'Producto Borrador', 'producto-borrador', null, null, null, false, false),
  ('d0000000-0000-0000-0000-000000000005', null,
   'Cable sin variantes activas', 'cable-sin-variantes', null, null, null, true, false);

insert into public.product_variants (id, product_id, sku, option1_value, price_ars_cents, sale_price_ars_cents, is_active) values
  ('e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001', 'CARG-20W', null, 2000000, 1800000, true),
  ('e0000000-0000-0000-0000-000000000002', 'd0000000-0000-0000-0000-000000000002', 'AUR-NEG', 'Negro', 5000000, null, true),
  ('e0000000-0000-0000-0000-000000000003', 'd0000000-0000-0000-0000-000000000002', 'AUR-BLA', 'Blanco', 5500000, null, true),
  ('e0000000-0000-0000-0000-000000000004', 'd0000000-0000-0000-0000-000000000003', 'FUN-1', null, 1000000, null, true),
  ('e0000000-0000-0000-0000-000000000005', 'd0000000-0000-0000-0000-000000000004', 'BOR-1', null, 100, null, true),
  ('e0000000-0000-0000-0000-000000000006', 'd0000000-0000-0000-0000-000000000005', 'CAB-1', null, 100, null, false);

select app_private.apply_stock_movement('e0000000-0000-0000-0000-000000000001', 'initial', 3, 'manual', null, 'test', null);
select app_private.apply_stock_movement('e0000000-0000-0000-0000-000000000003', 'initial', 2, 'manual', null, 'test', null);
select app_private.apply_stock_movement('e0000000-0000-0000-0000-000000000005', 'initial', 9, 'manual', null, 'test', null);

insert into public.product_images (product_id, storage_path, position) values
  ('d0000000-0000-0000-0000-000000000001',
   'products/d0000000-0000-0000-0000-000000000001/22222222-2222-4222-8222-222222222222.webp', 1),
  ('d0000000-0000-0000-0000-000000000001',
   'products/d0000000-0000-0000-0000-000000000001/11111111-1111-4111-8111-111111111111.webp', 0);

-- Paths must live in the product's own folder.
do $$ begin
  begin
    insert into public.product_images (product_id, storage_path)
    values ('d0000000-0000-0000-0000-000000000001',
            'products/d0000000-0000-0000-0000-000000000002/33333333-3333-4333-8333-333333333333.webp');
    raise exception 'ASSERTION FAILED: image path of another product was accepted';
  exception when check_violation then null;
  end;
  begin
    insert into public.product_images (product_id, storage_path)
    values ('d0000000-0000-0000-0000-000000000001', '../../secret.webp');
    raise exception 'ASSERTION FAILED: arbitrary image path was accepted';
  exception when check_violation then null;
  end;
end $$;

-- -----------------------------------------------------------------------------
-- Anonymous storefront visitor
-- -----------------------------------------------------------------------------
set local role anon;

do $$
declare r record;
begin
  perform test_catalog.assert(
    test_catalog.slugs() = 'cargador-rapido-20w,auriculares-bluetooth-pro,funda-silicona',
    'default listing: featured first, unavailable last, drafts and variant-less products hidden: ' || test_catalog.slugs());

  -- Text search
  perform test_catalog.assert(test_catalog.slugs('auriculares') = 'auriculares-bluetooth-pro', 'search by name');
  perform test_catalog.assert(test_catalog.slugs('SONICA') = 'auriculares-bluetooth-pro', 'search ignores accents and case');
  perform test_catalog.assert(test_catalog.slugs('rapido') = 'cargador-rapido-20w', 'search folds accents in data');
  perform test_catalog.assert(test_catalog.slugs('aur-bla') = 'auriculares-bluetooth-pro', 'search by variant SKU');
  perform test_catalog.assert(test_catalog.slugs('cargador 20w') = 'cargador-rapido-20w', 'all words must match');
  perform test_catalog.assert(test_catalog.slugs('cargador xyz') = '', 'one unmatched word excludes the product');
  perform test_catalog.assert(test_catalog.slugs('ruido') = 'auriculares-bluetooth-pro', 'search in description');
  perform test_catalog.assert(test_catalog.slugs('auriculares blanco') = 'auriculares-bluetooth-pro',
    'search matches variant option values together with the name');
  perform test_catalog.assert(test_catalog.slugs('cargadores apple') = 'cargador-rapido-20w',
    'search matches the category name');
  perform test_catalog.assert(test_catalog.slugs('100%') = 'funda-silicona', 'percent sign matched literally');
  perform test_catalog.assert(test_catalog.slugs('%') = 'funda-silicona', 'lone wildcard is not "match all"');
  perform test_catalog.assert(test_catalog.slugs('_') = '', 'underscore is not a single-char wildcard');
  perform test_catalog.assert(test_catalog.slugs('   ') = test_catalog.slugs(), 'blank query means no filter');

  -- Category (includes subcategories)
  perform test_catalog.assert(
    test_catalog.slugs(null, 'accesorios') = 'cargador-rapido-20w,funda-silicona', 'parent category includes children');
  perform test_catalog.assert(test_catalog.slugs(null, 'cargadores') = 'cargador-rapido-20w', 'child category');
  perform test_catalog.assert(test_catalog.slugs(null, 'no-existe') = '', 'unknown category is empty');

  -- Price and availability
  perform test_catalog.assert(
    test_catalog.slugs(null, null, 1900000) = 'auriculares-bluetooth-pro', 'min price uses effective (sale) price');
  perform test_catalog.assert(test_catalog.slugs(null, null, null, 1500000) = 'funda-silicona', 'max price');
  perform test_catalog.assert(
    test_catalog.slugs(null, null, null, null, true) = 'cargador-rapido-20w,auriculares-bluetooth-pro', 'only available');
  perform test_catalog.assert(
    test_catalog.slugs(null, null, null, null, false, true) = 'cargador-rapido-20w', 'featured only');

  -- Sorting and paging
  perform test_catalog.assert(
    test_catalog.slugs(null, null, null, null, false, false, 'price_desc')
      = 'auriculares-bluetooth-pro,cargador-rapido-20w,funda-silicona', 'price desc keeps unavailable last');
  perform test_catalog.assert(
    test_catalog.slugs(null, null, null, null, false, false, 'price_asc')
      = 'cargador-rapido-20w,auriculares-bluetooth-pro,funda-silicona', 'price asc');
  perform test_catalog.assert(
    test_catalog.slugs(null, null, null, null, false, false, 'featured', 1, 1) = 'auriculares-bluetooth-pro', 'paging');
  perform test_catalog.assert(
    (select max(total_count) from public.catalog_search(null, null, null, null, false, false, 'featured', 1, 0)) = 3,
    'total_count ignores the page size');
  perform test_catalog.assert(
    (select count(*) from public.catalog_search(null, null, null, null, false, false, 'featured', 1000, 0)) = 3,
    'limit is capped but still returns all rows here');

  -- Card fields
  select * into r from public.catalog_search('cargador');
  perform test_catalog.assert(r.price_from_cents = 1800000 and r.list_price_cents = 2000000 and r.has_sale,
    'sale price and list price for strike-through');
  perform test_catalog.assert(r.cover_image_path = 'products/d0000000-0000-0000-0000-000000000001/11111111-1111-4111-8111-111111111111.webp', 'cover image is the lowest position');
  perform test_catalog.assert(r.category_slug = 'cargadores' and r.category_name = 'Cargadores', 'category fields');
  perform test_catalog.assert(r.available_units = 3 and not r.has_price_range, 'single variant fields');

  select * into r from public.catalog_search('auriculares');
  perform test_catalog.assert(r.has_price_range and r.variant_count = 2 and r.available_units = 2,
    'multi-variant price range and stock');
  perform test_catalog.assert(r.cover_image_path is null, 'no image yields null cover');

  -- Internal functions stay closed even with schema usage granted.
  perform test_catalog.assert(
    not has_function_privilege('anon', 'app_private.transition_order(uuid,text,uuid)', 'EXECUTE'),
    'anon cannot execute internal commerce functions');
  perform test_catalog.assert(
    (select count(*) from pg_policies where schemaname = 'storage' and policyname = 'product-images: admin select') = 1,
    'admin-only select policy on product photos');
end $$;

reset role;

-- Reserved units are not available to new buyers.
select set_config('app.stock_change', 'on', true);
update public.product_variants set stock_reserved = 3 where sku = 'CARG-20W';
select set_config('app.stock_change', 'off', true);

set local role anon;
do $$ begin
  perform test_catalog.assert(
    test_catalog.slugs(null, null, null, null, true) = 'auriculares-bluetooth-pro',
    'fully reserved products count as unavailable');
end $$;
reset role;

-- Only the admin can register product photos.
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000cc', 'cliente-catalogo@movilmar.test');
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000cc', true);
do $$ begin
  begin
    insert into public.product_images (product_id, storage_path)
    values ('d0000000-0000-0000-0000-000000000002',
            'products/d0000000-0000-0000-0000-000000000002/44444444-4444-4444-8444-444444444444.webp');
    raise exception 'ASSERTION FAILED: customer registered a product photo';
  exception when insufficient_privilege then null;
  end;
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000aa', true);
do $$ begin
  insert into public.product_images (product_id, storage_path)
  values ('d0000000-0000-0000-0000-000000000002',
          'products/d0000000-0000-0000-0000-000000000002/44444444-4444-4444-8444-444444444444.webp');
  perform test_catalog.assert(
    (select cover_image_path from public.catalog_search('auriculares')) like '%44444444-4444%',
    'admin-registered photo becomes the cover');
end $$;
reset role;

-- Admins browsing the storefront see the same published catalog.
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000aa', true);
do $$ begin
  perform test_catalog.assert(public.is_admin(), 'fixture admin');
  perform test_catalog.assert(
    test_catalog.slugs() not like '%producto-borrador%', 'drafts hidden from admins in the storefront search');
end $$;
reset role;

rollback;

\echo 'catalog.test.sql: all assertions passed'
