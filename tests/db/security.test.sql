-- =============================================================================
-- Security audit. Run with `pnpm test:db`.
--
-- Part 1 checks the privilege catalog against explicit allowlists, so a new
-- table, function or grant that widens access fails here until it is
-- reviewed and added on purpose. Part 2 tries concrete escalations as a
-- signed-in customer and as an anonymous visitor.
-- =============================================================================
\set ON_ERROR_STOP 1
set client_min_messages = warning;

begin;

create schema test_sec;

create function test_sec.assert(p_condition boolean, p_message text) returns void
language plpgsql as $$
begin
  if p_condition is not true then raise exception 'ASSERTION FAILED: %', p_message; end if;
end;
$$;

-- Asserts two text sets are equal and names the difference when they are not.
create function test_sec.assert_set(p_actual text[], p_expected text[], p_message text) returns void
language plpgsql as $$
declare
  v_extra text[] := array(select unnest(p_actual) except select unnest(p_expected) order by 1);
  v_missing text[] := array(select unnest(p_expected) except select unnest(p_actual) order by 1);
begin
  if cardinality(v_extra) > 0 or cardinality(v_missing) > 0 then
    raise exception 'ASSERTION FAILED: % (unexpected: %, missing: %)', p_message, v_extra, v_missing;
  end if;
end;
$$;

-- Runs p_sql and asserts it is refused with insufficient_privilege (42501):
-- missing grant, RLS WITH CHECK violation or require_admin().
create function test_sec.expect_denied(p_sql text, p_message text) returns void
language plpgsql as $$
begin
  execute p_sql;
  raise exception 'ASSERTION FAILED (not denied): %', p_message;
exception
  when others then
    if sqlerrm like 'ASSERTION FAILED%' then raise; end if;
    if sqlstate <> '42501' then
      raise exception 'ASSERTION FAILED: % (expected 42501, got % %)', p_message, sqlstate, sqlerrm;
    end if;
end;
$$;

-- Number of rows a statement changed (RLS hides rows silently on UPDATE/DELETE).
create function test_sec.affected(p_sql text) returns bigint
language plpgsql as $$
declare v_count bigint;
begin
  execute p_sql;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

grant usage on schema test_sec to anon, authenticated, service_role;
grant execute on all functions in schema test_sec to anon, authenticated, service_role;

-- Functions created by extensions (pgcrypto lives in "extensions" on
-- Supabase, but in "public" on a bare Postgres) are not ours to audit.
create view test_sec.own_functions as
select p.oid, p.proname, n.nspname, p.prosecdef, p.proconfig
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname in ('public', 'app_private')
  and not exists (
    select 1 from pg_depend d
    where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e'
  );

create view test_sec.public_tables as
select c.oid, c.relname
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind in ('r', 'p');

-- =============================================================================
-- Part 1: privilege catalog
-- =============================================================================

-- SECURITY DEFINER bypasses RLS. Each one below validates the caller itself
-- (require_admin(), auth.uid() or service_role only).
select test_sec.assert_set(
  array(select proname::text from test_sec.own_functions where nspname = 'public' and prosecdef),
  array[
    'account_claim_guest_orders',
    'admin_confirm_manual_payment',
    'admin_mark_payment_refunded',
    'admin_record_stock_movement',
    'admin_resolve_review',
    'admin_update_order_status',
    'checkout_create_order',
    'expire_stale_reservations',
    'is_admin',
    'payments_apply_mercadopago'
  ],
  'SECURITY DEFINER functions in public are exactly the reviewed ones');

select test_sec.assert(
  not exists (
    select 1 from test_sec.own_functions
    where prosecdef
      and not exists (select 1 from unnest(proconfig) c where c like 'search_path=%')
  ),
  'every SECURITY DEFINER function pins its search_path');

select test_sec.assert_set(
  array(select proname::text from test_sec.own_functions
        where nspname = 'public' and has_function_privilege('anon', oid, 'execute')),
  array['catalog_search', 'is_admin'],
  'anonymous visitors can only call the catalog search and is_admin');

select test_sec.assert(
  not exists (
    select 1 from test_sec.own_functions
    where nspname = 'public'
      and proname in ('checkout_create_order', 'payments_apply_mercadopago', 'expire_stale_reservations')
      and (has_function_privilege('anon', oid, 'execute')
           or has_function_privilege('authenticated', oid, 'execute'))
  ),
  'checkout, payment application and expiry are server-only (service_role)');

select test_sec.assert(
  not exists (
    select 1 from test_sec.public_tables t
    where has_table_privilege('anon', t.oid, 'insert')
       or has_table_privilege('anon', t.oid, 'update')
       or has_table_privilege('anon', t.oid, 'delete')
       or has_any_column_privilege('anon', t.oid, 'insert')
       or has_any_column_privilege('anon', t.oid, 'update')
  ),
  'anonymous visitors cannot write any table');

select test_sec.assert_set(
  array(select relname::text from test_sec.public_tables t
        where has_table_privilege('anon', t.oid, 'select')),
  array['categories', 'product_images', 'product_variants', 'products', 'store_settings'],
  'anonymous visitors can read only catalog tables and public store settings');

-- Writes on these tables are further limited by RLS (own rows or admin) and,
-- for orders/profiles, by column grants.
select test_sec.assert_set(
  array(select relname::text from test_sec.public_tables t
        where has_table_privilege('authenticated', t.oid, 'insert')
           or has_table_privilege('authenticated', t.oid, 'update')
           or has_table_privilege('authenticated', t.oid, 'delete')
           or has_any_column_privilege('authenticated', t.oid, 'insert')
           or has_any_column_privilege('authenticated', t.oid, 'update')),
  array['addresses', 'cart_items', 'carts', 'categories', 'orders', 'product_images',
        'product_variants', 'products', 'profiles', 'store_settings'],
  'signed-in users can write only the reviewed tables');

select test_sec.assert_set(
  array(select attname::text from pg_attribute
        where attrelid = 'public.orders'::regclass and attnum > 0 and not attisdropped
          and has_column_privilege('authenticated', attrelid, attnum, 'update')),
  array['admin_notes'],
  'the only order column editable through the API is admin_notes');

select test_sec.assert_set(
  array(select attname::text from pg_attribute
        where attrelid = 'public.profiles'::regclass and attnum > 0 and not attisdropped
          and has_column_privilege('authenticated', attrelid, attnum, 'update')),
  array['first_name', 'last_name', 'phone'],
  'profiles expose only name and phone for update');

select test_sec.assert(
  not exists (
    select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('v', 'm')
      and not coalesce('security_invoker=true' = any (c.reloptions), false)
  ),
  'public views (if any) run with the caller''s permissions');

-- =============================================================================
-- Fixtures
-- =============================================================================
insert into auth.users (id, email, email_confirmed_at) values
  ('5ec00000-0000-0000-0000-00000000000a', 'admin-sec@movilmar.test', now()),
  ('5ec00000-0000-0000-0000-00000000000c', 'cliente-sec@movilmar.test', now()),
  ('5ec00000-0000-0000-0000-00000000000d', 'otro-sec@movilmar.test', now());
insert into public.user_roles (user_id, role) values ('5ec00000-0000-0000-0000-00000000000a', 'admin');

insert into public.products (id, name, slug, is_active) values
  ('5ec10000-0000-0000-0000-000000000001', 'Cargador sec', 'cargador-sec', true),
  ('5ec10000-0000-0000-0000-000000000002', 'Borrador sec', 'borrador-sec', false);
select set_config('app.stock_change', 'on', true);
insert into public.product_variants (id, product_id, sku, price_ars_cents, stock_on_hand) values
  ('5ec20000-0000-0000-0000-000000000001', '5ec10000-0000-0000-0000-000000000001', 'SEC-1', 1000, 10);
select set_config('app.stock_change', 'off', true);

insert into public.addresses (id, user_id, recipient_name, phone, street, street_number, city, province, postal_code)
values ('5ec30000-0000-0000-0000-00000000000d', '5ec00000-0000-0000-0000-00000000000d',
        'Otro', '1144445555', 'Calle', '1', 'CABA', 'CABA', '1000');
insert into public.carts (id, user_id) values
  ('5ec40000-0000-0000-0000-00000000000d', '5ec00000-0000-0000-0000-00000000000d');

-- An order owned by the customer, created the way the server does it.
set local role service_role;
create temp table sec_order on commit drop as
select order_id from public.checkout_create_order(
  '5ec00000-0000-0000-0000-00000000000c', repeat('5', 64),
  '{"first_name":"C","last_name":"S","email":"cliente-sec@movilmar.test","phone":"1144445555"}',
  '[{"variant_id":"5ec20000-0000-0000-0000-000000000001","quantity":1}]', 'cash_on_pickup', 'pickup');
reset role;
grant select on sec_order to authenticated, anon;

-- =============================================================================
-- Part 2a: every admin RPC refuses customers and visitors
-- =============================================================================
create function test_sec.call_with_dummies(p_oid oid) returns text
language sql stable as $$
  select format('select public.%I(%s)', p.proname,
    coalesce(string_agg(
      case t.typname
        when 'uuid'    then quote_literal(gen_random_uuid()) || '::uuid'
        when 'text'    then quote_literal('x') || '::text'
        when 'jsonb'   then quote_literal('[]') || '::jsonb'
        when 'int4'    then '1::integer'
        when 'int8'    then '1::bigint'
        when 'date'    then 'current_date'
        when 'bool'    then 'false'
        else 'null::' || format_type(t.oid, null)
      end, ', ' order by a.ord), ''))
  from pg_proc p
  left join lateral unnest(p.proargtypes::oid[]) with ordinality as a(typ, ord) on true
  left join pg_type t on t.oid = a.typ
  where p.oid = p_oid
  group by p.proname;
$$;
grant execute on function test_sec.call_with_dummies(oid) to anon, authenticated;

create temp table sec_admin_calls on commit drop as
select proname::text as name, test_sec.call_with_dummies(oid) as stmt
from test_sec.own_functions
where nspname = 'public' and proname like 'admin\_%';
grant select on sec_admin_calls to anon, authenticated;

select test_sec.assert((select count(*) from sec_admin_calls) >= 12, 'admin RPCs were discovered');

set local role authenticated;
select set_config('request.jwt.claim.sub', '5ec00000-0000-0000-0000-00000000000c', true);
select test_sec.expect_denied(stmt, 'customer calling ' || name) from sec_admin_calls;

set local role anon;
select set_config('request.jwt.claim.sub', '', true);
select test_sec.expect_denied(stmt, 'visitor calling ' || name) from sec_admin_calls;
select test_sec.expect_denied('select public.account_claim_guest_orders()', 'visitor claiming orders');
reset role;

-- =============================================================================
-- Part 2b: escalation attempts as a signed-in customer
-- =============================================================================
set local role authenticated;
select set_config('request.jwt.claim.sub', '5ec00000-0000-0000-0000-00000000000c', true);

select test_sec.assert(not public.is_admin(), 'the customer is not an admin');

select test_sec.expect_denied(
  $q$insert into public.user_roles (user_id, role) values ('5ec00000-0000-0000-0000-00000000000c', 'admin')$q$,
  'customer cannot grant themselves the admin role');

select test_sec.expect_denied(
  $q$update public.orders set order_status = 'delivered', total_ars_cents = 1 where id = (select order_id from sec_order)$q$,
  'customer cannot change status or total of their own order');

select test_sec.assert(
  test_sec.affected($q$update public.orders set admin_notes = 'hola' where id = (select order_id from sec_order)$q$) = 0,
  'customer cannot write admin notes on their own order');

select test_sec.expect_denied(
  $q$update public.payments set status = 'approved'$q$,
  'customer cannot edit payments');

select test_sec.expect_denied(
  $q$insert into public.products (name, slug) values ('x', 'x-sec')$q$,
  'customer cannot create products');

select test_sec.assert(
  test_sec.affected($q$update public.product_variants set price_ars_cents = 1 where sku = 'SEC-1'$q$) = 0,
  'customer cannot change prices');

select test_sec.assert(
  test_sec.affected($q$update public.store_settings set bank_transfer_cbu = '0000000000000000000000'$q$) = 0,
  'customer cannot change store settings (bank details)');

select test_sec.assert(
  test_sec.affected($q$update public.profiles set first_name = 'X' where id = '5ec00000-0000-0000-0000-00000000000d'$q$) = 0,
  'customer cannot edit another user''s profile');

select test_sec.assert(
  (select count(*) from public.addresses where user_id = '5ec00000-0000-0000-0000-00000000000d') = 0,
  'customer cannot read another user''s addresses');

select test_sec.expect_denied(
  $q$insert into public.addresses (user_id, recipient_name, phone, street, street_number, city, province, postal_code)
     values ('5ec00000-0000-0000-0000-00000000000d', 'X', '1144445555', 'C', '1', 'CABA', 'CABA', '1000')$q$,
  'customer cannot create an address for another user');

select test_sec.expect_denied(
  $q$insert into public.cart_items (cart_id, variant_id, quantity)
     values ('5ec40000-0000-0000-0000-00000000000d', '5ec20000-0000-0000-0000-000000000001', 1)$q$,
  'customer cannot add items to another user''s cart');

select test_sec.assert(
  (select count(*) from public.payments) = 0
  and (select count(*) from public.payment_events) = 0
  and (select count(*) from public.admin_audit_log) = 0
  and (select count(*) from public.order_status_history) = 0
  and (select count(*) from public.inventory_movements) = 0,
  'payments, audit log, order history and stock movements are admin-only');

select test_sec.assert(
  (select count(*) from public.products where slug = 'borrador-sec') = 0,
  'unpublished products stay hidden from customers');

select test_sec.expect_denied(
  $q$insert into storage.objects (bucket_id, name) values ('product-images', 'x/evil.png')$q$,
  'customer cannot upload product images');

-- The customer still sees their own order (sanity check for the RLS above).
select test_sec.assert(
  (select count(*) from public.orders where id = (select order_id from sec_order)) = 1,
  'customer sees their own order');

-- Another customer does not.
select set_config('request.jwt.claim.sub', '5ec00000-0000-0000-0000-00000000000d', true);
select test_sec.assert(
  (select count(*) from public.orders where id = (select order_id from sec_order)) = 0
  and (select count(*) from public.order_items where order_id = (select order_id from sec_order)) = 0,
  'another customer cannot see the order or its items');
reset role;

-- =============================================================================
-- Part 2c: anonymous visitor
-- =============================================================================
set local role anon;
select set_config('request.jwt.claim.sub', '', true);
select test_sec.expect_denied('select count(*) from public.orders', 'visitors cannot read orders');
select test_sec.expect_denied('select count(*) from public.profiles', 'visitors cannot read profiles');
select test_sec.expect_denied('select count(*) from public.user_roles', 'visitors cannot read roles');
select test_sec.expect_denied('select count(*) from public.email_outbox', 'visitors cannot read the email outbox');
select test_sec.assert(
  (select count(*) from public.products where slug = 'borrador-sec') = 0,
  'unpublished products stay hidden from visitors');
reset role;

rollback;

\echo 'security.test.sql: all assertions passed'
