-- =============================================================================
-- Admin accounts cannot place orders.
--
-- The admin account manages the store; buying with it would mix staff and
-- customer data (an admin reads every customer's rows). The storefront hides
-- the checkout for admins and the server action refuses; this trigger is the
-- backstop in the database. Admins can still buy signed out, as a guest.
-- =============================================================================

create or replace function app_private.forbid_admin_orders()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.user_id is not null and exists (
    select 1 from public.user_roles r where r.user_id = new.user_id and r.role = 'admin'
  ) then
    raise exception 'admin accounts cannot place orders'
      using errcode = '42501',
            hint = 'Sign out and buy as a customer or guest.';
  end if;
  return new;
end;
$$;

revoke execute on function app_private.forbid_admin_orders() from public, anon, authenticated;

create trigger orders_forbid_admin
  before insert on public.orders
  for each row execute function app_private.forbid_admin_orders();
