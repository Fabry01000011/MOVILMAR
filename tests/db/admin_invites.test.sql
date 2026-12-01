-- =============================================================================
-- Admin invites. Run with `pnpm test:db`.
-- =============================================================================
\set ON_ERROR_STOP 1
set client_min_messages = warning;

begin;

create schema test_inv;
create function test_inv.assert(p_condition boolean, p_message text) returns void
language plpgsql as $$
begin
  if p_condition is not true then raise exception 'ASSERTION FAILED: %', p_message; end if;
end;
$$;
create function test_inv.is_admin(p_id uuid) returns boolean
language sql as $$ select exists (select 1 from public.user_roles where user_id = p_id and role = 'admin') $$;
grant usage on schema test_inv to anon, authenticated, service_role;
grant execute on all functions in schema test_inv to anon, authenticated, service_role;

insert into app_private.admin_invites (email) values ('dueno@movilmar.test');

-- 1. Signing up with the invited address is not enough: it must be confirmed.
insert into auth.users (id, email) values ('1a000000-0000-0000-0000-000000000001', 'Dueno@Movilmar.test');
select test_inv.assert(not test_inv.is_admin('1a000000-0000-0000-0000-000000000001'),
  'an unconfirmed account does not get the role');
select test_inv.assert(exists (select 1 from app_private.admin_invites where email = 'dueno@movilmar.test'),
  'the invite waits for the confirmation');

-- 2. Confirming the email grants the role (case-insensitive) and consumes the invite.
update auth.users set email_confirmed_at = now() where id = '1a000000-0000-0000-0000-000000000001';
select test_inv.assert(test_inv.is_admin('1a000000-0000-0000-0000-000000000001'),
  'confirming the invited email grants the admin role');
select test_inv.assert(not exists (select 1 from app_private.admin_invites),
  'the invite is single-use');
select test_inv.assert(exists (
  select 1 from public.admin_audit_log
  where action = 'admin_invite_accepted' and entity_id = '1a000000-0000-0000-0000-000000000001'),
  'the grant is audited');

-- 3. Google sign-ins arrive already confirmed.
insert into app_private.admin_invites (email) values ('google@movilmar.test');
insert into auth.users (id, email, email_confirmed_at)
values ('1a000000-0000-0000-0000-000000000002', 'google@movilmar.test', now());
select test_inv.assert(test_inv.is_admin('1a000000-0000-0000-0000-000000000002'),
  'a confirmed sign-up with an invited email becomes admin');

-- 4. Other confirmed accounts are unaffected, and a used invite cannot be reused.
insert into auth.users (id, email, email_confirmed_at)
values ('1a000000-0000-0000-0000-000000000003', 'cliente@movilmar.test', now());
select test_inv.assert(not test_inv.is_admin('1a000000-0000-0000-0000-000000000003'),
  'customers without an invite stay customers');
update auth.users set email = 'dueno@movilmar.test' where id = '1a000000-0000-0000-0000-000000000003';
select test_inv.assert(not test_inv.is_admin('1a000000-0000-0000-0000-000000000003'),
  'a consumed invite cannot be claimed again by changing the email');

-- 5. A confirmed email change to an invited address is honoured.
insert into app_private.admin_invites (email) values ('nuevo@movilmar.test');
update auth.users set email = 'nuevo@movilmar.test' where id = '1a000000-0000-0000-0000-000000000003';
select test_inv.assert(test_inv.is_admin('1a000000-0000-0000-0000-000000000003'),
  'changing a confirmed account to an invited email grants the role');

-- 6. Invites are invisible and untouchable from the API.
select test_inv.assert(
  not has_table_privilege('anon', 'app_private.admin_invites', 'select')
  and not has_table_privilege('authenticated', 'app_private.admin_invites', 'select')
  and not has_table_privilege('authenticated', 'app_private.admin_invites', 'insert'),
  'only the database owner can read or create invites');

do $$ begin
  insert into app_private.admin_invites (email) values ('Mayus@Movilmar.test');
  raise exception 'ASSERTION FAILED (no error): invites must be stored lowercased';
exception when check_violation then null;
end $$;

rollback;

\echo 'admin_invites.test.sql: all assertions passed'
