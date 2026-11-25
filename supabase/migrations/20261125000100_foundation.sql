-- =============================================================================
-- MOVILMAR · Foundation: schemas, helpers and roles
-- =============================================================================
-- Conventions
--   * Money: bigint cents (ARS). Never numeric/float in application code.
--   * Status columns: text + CHECK constraints (easier to evolve than enums).
--   * `app_private` holds internal functions that must NOT be exposed through
--     the Supabase Data API. Only `public` is exposed.
--   * Every table in `public` has RLS enabled (see the rls migration).
-- =============================================================================

create extension if not exists pgcrypto;

create schema if not exists app_private;
revoke all on schema app_private from public;
grant usage on schema app_private to postgres, service_role;

-- Keeps `updated_at` honest regardless of who writes the row.
create or replace function app_private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Guards append-only audit tables against UPDATE/DELETE, including by the
-- service role. Corrections must be new rows, never silent edits.
create or replace function app_private.prevent_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception '% is append-only', tg_table_name
    using errcode = 'P0001';
end;
$$;

-- -----------------------------------------------------------------------------
-- Roles. A single admin today; the table allows more without a migration.
-- Rows are inserted manually (SQL editor / seed), never from the app.
-- -----------------------------------------------------------------------------
create table public.user_roles (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  role       text not null check (role in ('admin')),
  created_at timestamptz not null default now()
);

comment on table public.user_roles is
  'Role grants. Inserted manually; there is no public admin sign-up.';

-- SECURITY DEFINER so RLS policies can call it without recursing into
-- user_roles policies. Reads auth.uid() from the verified JWT.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_roles ur
    where ur.user_id = (select auth.uid())
      and ur.role = 'admin'
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated, service_role;

-- Raises unless the caller is an admin. Used at the top of admin RPCs.
create or replace function app_private.require_admin()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null or not public.is_admin() then
    raise exception 'admin privileges required' using errcode = '42501';
  end if;
  return v_uid;
end;
$$;

-- -----------------------------------------------------------------------------
-- Admin audit log (append-only)
-- -----------------------------------------------------------------------------
create table public.admin_audit_log (
  id          bigint generated always as identity primary key,
  actor_id    uuid references auth.users (id) on delete set null,
  action      text not null,
  entity_type text not null,
  entity_id   text,
  details     jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);

create index admin_audit_log_entity_idx
  on public.admin_audit_log (entity_type, entity_id, created_at desc);

create trigger admin_audit_log_append_only
  before update or delete on public.admin_audit_log
  for each row execute function app_private.prevent_mutation();

create or replace function app_private.audit(
  p_actor uuid,
  p_action text,
  p_entity_type text,
  p_entity_id text,
  p_details jsonb default '{}'::jsonb
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.admin_audit_log (actor_id, action, entity_type, entity_id, details)
  values (p_actor, p_action, p_entity_type, p_entity_id, coalesce(p_details, '{}'::jsonb));
$$;
