-- =============================================================================
-- MOVILMAR · Customer account helpers
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Default address. A partial unique index allows one default per user, and
-- Postgres checks it row by row, so "unset all, then set one" must be two
-- statements inside one transaction. SECURITY INVOKER: RLS limits both
-- statements to the caller's own addresses.
-- -----------------------------------------------------------------------------
create or replace function public.account_set_default_address(p_address_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'sign in required' using errcode = '42501';
  end if;
  if not exists (select 1 from public.addresses where id = p_address_id) then
    raise exception 'address not found' using errcode = 'P0002';
  end if;

  update public.addresses set is_default = false where is_default and id <> p_address_id;
  update public.addresses set is_default = true where id = p_address_id;
end;
$$;

revoke all on function public.account_set_default_address(uuid) from public, anon;
grant execute on function public.account_set_default_address(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- Link guest orders to the account that owns the same, VERIFIED email.
-- The email comes from auth.users (confirmed by Supabase Auth), never from
-- the browser, so nobody can claim orders by typing someone else's address.
-- SECURITY DEFINER because orders.user_id only changes inside commerce
-- functions (guard trigger) and customers cannot update orders.
-- -----------------------------------------------------------------------------
create or replace function public.account_claim_guest_orders()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := (select auth.uid());
  v_email text;
  v_count integer;
begin
  if v_uid is null then
    raise exception 'sign in required' using errcode = '42501';
  end if;

  select lower(u.email) into v_email
  from auth.users u
  where u.id = v_uid and u.email_confirmed_at is not null;
  if v_email is null then
    return 0; -- unverified email: nothing to claim
  end if;

  perform set_config('app.order_change', 'on', true);
  update public.orders
  set user_id = v_uid
  where user_id is null and lower(customer_email) = v_email;
  get diagnostics v_count = row_count;
  perform set_config('app.order_change', 'off', true);

  return v_count;
end;
$$;

revoke all on function public.account_claim_guest_orders() from public, anon;
grant execute on function public.account_claim_guest_orders() to authenticated;
