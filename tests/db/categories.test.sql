-- =============================================================================
-- Category hierarchy and admin-only writes. Run with `pnpm test:db`.
-- =============================================================================
\set ON_ERROR_STOP 1
set client_min_messages = warning;

begin;

create schema test_cat;
create function test_cat.expect_error(p_sql text, p_state text, p_message text) returns void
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
grant usage on schema test_cat to authenticated;
grant execute on all functions in schema test_cat to authenticated;

insert into public.categories (id, parent_id, name, slug) values
  ('ca000000-0000-0000-0000-000000000001', null, 'Raíz', 'cat-raiz'),
  ('ca000000-0000-0000-0000-000000000002', 'ca000000-0000-0000-0000-000000000001', 'Hija', 'cat-hija'),
  ('ca000000-0000-0000-0000-000000000003', null, 'Otra raíz', 'cat-otra');

select test_cat.expect_error($$
  insert into public.categories (parent_id, name, slug)
  values ('ca000000-0000-0000-0000-000000000002', 'Nieta', 'cat-nieta')$$,
  '23514', 'a subcategory cannot have subcategories');

select test_cat.expect_error($$
  update public.categories set parent_id = 'ca000000-0000-0000-0000-000000000003'
  where id = 'ca000000-0000-0000-0000-000000000001'$$,
  '23514', 'a category with children cannot become a subcategory');

-- Moving a leaf between top-level parents is fine.
update public.categories set parent_id = 'ca000000-0000-0000-0000-000000000003'
where id = 'ca000000-0000-0000-0000-000000000002';

select test_cat.expect_error($$
  delete from public.categories where id = 'ca000000-0000-0000-0000-000000000003'$$,
  '23503', 'a category with subcategories cannot be deleted');

-- Customers cannot write categories (RLS hides the row from the update).
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000c9', 'cliente-cat@movilmar.test');
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c9', true);
select test_cat.expect_error($$
  insert into public.categories (name, slug) values ('Hack', 'cat-hack')$$,
  '42501', 'customers cannot create categories');
do $$
declare n int;
begin
  update public.categories set name = 'Hackeada' where slug = 'cat-raiz';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'ASSERTION FAILED: customer renamed a category'; end if;
end $$;
reset role;

\echo categories.test.sql: all assertions passed
rollback;
