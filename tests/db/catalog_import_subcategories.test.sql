-- =============================================================================
-- Catalog import with subcategories (NEX export). Run with `pnpm test:db`.
-- =============================================================================
\set ON_ERROR_STOP 1
set client_min_messages = warning;

begin;

create schema test_isc;
create function test_isc.assert(p_condition boolean, p_message text) returns void
language plpgsql as $$
begin
  if p_condition is not true then raise exception 'ASSERTION FAILED: %', p_message; end if;
end;
$$;
create function test_isc.expect_error(p_sql text, p_state text, p_message text) returns void
language plpgsql as $$
begin
  execute p_sql;
  raise exception 'ASSERTION FAILED: % (no error raised)', p_message;
exception when others then
  if sqlerrm like 'ASSERTION FAILED%' then raise; end if;
  if sqlstate <> p_state then
    raise exception 'ASSERTION FAILED: % (got % %, expected %)', p_message, sqlstate, sqlerrm, p_state;
  end if;
end;
$$;
-- Category path of a product: "Parent > Child" or "Parent".
create function test_isc.path(p_slug text) returns text
language sql as $$
  select coalesce(p.name || ' > ', '') || c.name
  from public.products pr
  join public.categories c on c.id = pr.category_id
  left join public.categories p on p.id = c.parent_id
  where pr.slug = p_slug
$$;
grant usage on schema test_isc to authenticated;
grant execute on all functions in schema test_isc to authenticated;

insert into auth.users (id, email) values ('15c00000-0000-0000-0000-00000000000a', 'admin-isc@movilmar.test');
insert into public.user_roles (user_id, role) values ('15c00000-0000-0000-0000-00000000000a', 'admin');

set local role authenticated;
select set_config('request.jwt.claim.sub', '15c00000-0000-0000-0000-00000000000a', true);

-- Same names at both levels (the subcategory exists BEFORE the top-level one),
-- and the same subcategory under two parents.
select public.admin_import_catalog($j$[
  {"slug":"isc-foco","name":"Foco","category":"Ferretería","subcategory":"Electricidad",
   "variants":[{"sku":"ISC-2","price_ars_cents":100000,"stock":1}]},
  {"slug":"isc-tira-led","name":"Tira led","category":"Electricidad","subcategory":"Iluminación",
   "variants":[{"sku":"ISC-1","price_ars_cents":100000,"stock":1}]},
  {"slug":"isc-ficha","name":"Ficha","category":"Electricidad","subcategory":"Fichas",
   "variants":[{"sku":"ISC-3","price_ars_cents":100000,"stock":1}]},
  {"slug":"isc-cinta-fer","name":"Cinta aisladora","category":"Ferretería","subcategory":"Cintas",
   "variants":[{"sku":"ISC-4","price_ars_cents":100000,"stock":1}]},
  {"slug":"isc-cinta-peg","name":"Cinta doble faz","category":"Pegamentos","subcategory":"Cintas",
   "variants":[{"sku":"ISC-5","price_ars_cents":100000,"stock":1}]},
  {"slug":"isc-arena","name":"Arena","category":null,
   "variants":[{"sku":"ISC-6","price_ars_cents":100000,"stock":1}]}
]$j$);

select test_isc.assert(test_isc.path('isc-tira-led') = 'Electricidad > Iluminación', 'subcategory created under its parent');
select test_isc.assert(test_isc.path('isc-foco') = 'Ferretería > Electricidad', 'a subcategory may share a name with a top-level category');
select test_isc.assert(test_isc.path('isc-ficha') = 'Electricidad > Fichas',
  'a top-level name never resolves to the subcategory of the same name');
select test_isc.assert(test_isc.path('isc-cinta-fer') = 'Ferretería > Cintas'
  and test_isc.path('isc-cinta-peg') = 'Pegamentos > Cintas', 'the same subcategory name under two parents');
select test_isc.assert(
  (select count(*) from public.categories where name = 'Cintas') = 2
  and (select bool_and(slug like '%-cintas') from public.categories where name = 'Cintas'),
  'subcategory slugs are prefixed with the parent');
select test_isc.assert(
  (select count(*) from public.products where slug = 'isc-arena' and category_id is null) = 1,
  'rows without a category stay uncategorized');

-- Re-importing (case/accent differences) reuses the same categories.
select public.admin_import_catalog($j$[
  {"slug":"isc-tira-led","name":"Tira led","category":"electricidad","subcategory":"ILUMINACION",
   "variants":[{"sku":"ISC-1","price_ars_cents":120000,"stock":3}]}
]$j$);
select test_isc.assert(
  (select count(*) from public.categories where app_private.fold(name) = 'iluminacion') = 1,
  're-import matches categories regardless of case and accents');
select test_isc.assert(
  (select stock_on_hand from public.product_variants where sku = 'ISC-1') = 3,
  're-import updates stock as a physical count');

-- Invalid shapes.
select test_isc.expect_error($q$select public.admin_import_catalog($j$[
  {"slug":"isc-x","name":"X","subcategory":"Sola","variants":[{"sku":"ISC-9","price_ars_cents":100,"stock":0}]}
]$j$)$q$, '22023', 'a subcategory needs a category');
select test_isc.expect_error($q$select public.admin_import_catalog($j$[
  {"slug":"isc-y","name":"Y","category":"ferreteria-cintas","subcategory":"Nieta",
   "variants":[{"sku":"ISC-10","price_ars_cents":100,"stock":0}]}
]$j$)$q$, '22023', 'no third level under a subcategory');

reset role;
rollback;

\echo 'catalog_import_subcategories.test.sql: all assertions passed'
