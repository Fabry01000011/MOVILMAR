-- =============================================================================
-- Admin invites: grant the admin role to an email before the account exists.
--
-- The role is granted only once Supabase Auth marks the email as confirmed
-- (verification link or Google sign-in). Granting on sign-up alone would let
-- anyone who registers that address first take over the panel. This relies on
-- "Confirm email" staying enabled in Supabase Auth.
--
-- Invites are data, not schema: add them per environment with
--   insert into app_private.admin_invites (email) values ('owner@example.com');
-- =============================================================================

create table app_private.admin_invites (
  email      text primary key check (email = lower(btrim(email)) and email like '%_@_%'),
  created_at timestamptz not null default now()
);

comment on table app_private.admin_invites is
  'Emails that become admin when their account is confirmed. One use each.';

alter table app_private.admin_invites enable row level security;
revoke all on app_private.admin_invites from public, anon, authenticated;

create or replace function app_private.apply_admin_invite()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email_confirmed_at is null or new.email is null then
    return new;
  end if;

  -- Consume the invite atomically so it can only ever be used once.
  delete from app_private.admin_invites where email = lower(btrim(new.email));
  if found then
    insert into public.user_roles (user_id, role)
    values (new.id, 'admin')
    on conflict do nothing;

    insert into public.admin_audit_log (actor_id, action, entity_type, entity_id, details)
    values (null, 'admin_invite_accepted', 'user', new.id::text,
            jsonb_build_object('email', lower(btrim(new.email))));
  end if;
  return new;
end;
$$;

revoke execute on function app_private.apply_admin_invite() from public, anon, authenticated;

-- Fires on sign-up (Google arrives already confirmed), on confirmation of the
-- email link, and on a confirmed email change.
create trigger on_auth_user_admin_invite
  after insert or update of email, email_confirmed_at on auth.users
  for each row execute function app_private.apply_admin_invite();
