-- =============================================================================
-- Email outbox queued by order changes. Run with `pnpm test:db`.
-- =============================================================================
\set ON_ERROR_STOP 1
set client_min_messages = warning;

begin;

create schema test_mail;
create function test_mail.assert(p_condition boolean, p_message text) returns void
language plpgsql as $$
begin
  if p_condition is not true then raise exception 'ASSERTION FAILED: %', p_message; end if;
end;
$$;
grant usage on schema test_mail to anon, authenticated, service_role;
grant execute on all functions in schema test_mail to anon, authenticated, service_role;
create table test_mail.o (k text primary key, id uuid);
grant all on test_mail.o to service_role, authenticated;

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000f7', 'admin-mail@movilmar.test');
insert into public.user_roles (user_id, role) values ('00000000-0000-0000-0000-0000000000f7', 'admin');
insert into public.products (id, name, slug, is_active) values
  ('f7000000-0000-0000-0000-000000000001', 'Cable mail', 'cable-mail', true);
select set_config('app.stock_change', 'on', true);
insert into public.product_variants (id, product_id, sku, price_ars_cents, stock_on_hand) values
  ('f7100000-0000-0000-0000-000000000001', 'f7000000-0000-0000-0000-000000000001', 'MAIL-1', 1000, 20);
select set_config('app.stock_change', 'off', true);

set local role service_role;
insert into test_mail.o select 'a', order_id from public.checkout_create_order(null, repeat('7', 64),
  '{"first_name":"M","last_name":"M","email":"m@example.com","phone":"1144445555"}',
  '[{"variant_id":"f7100000-0000-0000-0000-000000000001","quantity":1}]', 'cash_on_pickup', 'pickup');
reset role;

create function test_mail.kinds() returns text[] language sql as $$
  select coalesce(array_agg(kind order by id), '{}') from public.email_outbox
  where order_id = (select id from test_mail.o where k = 'a');
$$;

select test_mail.assert(test_mail.kinds() = array['store_new_order'], 'a new order notifies the store');

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000f7', true);
select public.admin_update_order_status((select id from test_mail.o where k = 'a'), 'confirmed', null);
select public.admin_update_order_status((select id from test_mail.o where k = 'a'), 'preparing', null);
select public.admin_update_order_status((select id from test_mail.o where k = 'a'), 'ready_for_pickup', null);
reset role;

select test_mail.assert(
  test_mail.kinds() = array['store_new_order', 'order_confirmed', 'ready_for_pickup'],
  'customer-facing steps are queued once each; "preparing" sends nothing');

-- The same change cannot queue the same email twice.
insert into public.order_status_history (order_id, field, from_value, to_value, actor_type)
values ((select id from test_mail.o where k = 'a'), 'order_status', 'preparing', 'ready_for_pickup', 'system');
select test_mail.assert(cardinality(test_mail.kinds()) = 3, 'no duplicate emails');

-- Customers cannot read the outbox.
set local role authenticated;
do $$
begin
  perform 1 from public.email_outbox;
  raise exception 'ASSERTION FAILED: authenticated read the outbox';
exception when insufficient_privilege then null;
end $$;
reset role;

\echo email_outbox.test.sql: all assertions passed
rollback;
