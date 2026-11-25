-- =============================================================================
-- MOVILMAR · Row Level Security
-- =============================================================================
-- Principles
--   * RLS is enabled on every public table. No table relies on the app alone.
--   * Customers can read/write only their own rows.
--   * Catalog is publicly readable only when published.
--   * Orders, payments, reservations and movements are never written directly
--     by clients: they change through SECURITY DEFINER functions.
--   * `(select auth.uid())` is wrapped in a subquery so Postgres evaluates it
--     once per statement instead of once per row.
-- =============================================================================

alter table public.user_roles            enable row level security;
alter table public.admin_audit_log       enable row level security;
alter table public.profiles              enable row level security;
alter table public.addresses             enable row level security;
alter table public.categories            enable row level security;
alter table public.products              enable row level security;
alter table public.product_variants      enable row level security;
alter table public.product_images        enable row level security;
alter table public.inventory_movements   enable row level security;
alter table public.store_settings        enable row level security;
alter table public.carts                 enable row level security;
alter table public.cart_items            enable row level security;
alter table public.orders                enable row level security;
alter table public.order_items           enable row level security;
alter table public.stock_reservations    enable row level security;
alter table public.order_status_history  enable row level security;
alter table public.payments              enable row level security;
alter table public.payment_events        enable row level security;

-- Start from zero and grant only what each role needs.
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

-- -----------------------------------------------------------------------------
-- Roles & audit
-- -----------------------------------------------------------------------------
grant select on public.user_roles to authenticated;
create policy "user_roles: read own" on public.user_roles
  for select to authenticated
  using (user_id = (select auth.uid()));

grant select on public.admin_audit_log to authenticated;
create policy "audit: admin read" on public.admin_audit_log
  for select to authenticated
  using ((select public.is_admin()));

-- -----------------------------------------------------------------------------
-- Profiles & addresses
-- -----------------------------------------------------------------------------
grant select, update (first_name, last_name, phone) on public.profiles to authenticated;

create policy "profiles: read own or admin" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()));

create policy "profiles: update own" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

grant select, insert, update, delete on public.addresses to authenticated;

create policy "addresses: read own or admin" on public.addresses
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

create policy "addresses: insert own" on public.addresses
  for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "addresses: update own" on public.addresses
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "addresses: delete own" on public.addresses
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- -----------------------------------------------------------------------------
-- Catalog: public read when published; admin full access.
-- Stock columns are readable (needed to show availability) but only change
-- through inventory functions (enforced by trigger).
-- -----------------------------------------------------------------------------
grant select on public.categories, public.products, public.product_variants, public.product_images
  to anon, authenticated;
grant insert, update, delete on public.categories, public.products, public.product_images
  to authenticated;
grant insert, update, delete on public.product_variants to authenticated;

create policy "categories: public read active" on public.categories
  for select to anon, authenticated
  using (is_active or (select public.is_admin()));
create policy "categories: admin write" on public.categories
  for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "products: public read active" on public.products
  for select to anon, authenticated
  using (is_active or (select public.is_admin()));
create policy "products: admin write" on public.products
  for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "variants: public read active" on public.product_variants
  for select to anon, authenticated
  using (
    (is_active and exists (
      select 1 from public.products p where p.id = product_id and p.is_active
    ))
    or (select public.is_admin())
  );
create policy "variants: admin write" on public.product_variants
  for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "images: public read active" on public.product_images
  for select to anon, authenticated
  using (
    exists (select 1 from public.products p where p.id = product_id and p.is_active)
    or (select public.is_admin())
  );
create policy "images: admin write" on public.product_images
  for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

grant select on public.inventory_movements to authenticated;
create policy "movements: admin read" on public.inventory_movements
  for select to authenticated
  using ((select public.is_admin()));

-- -----------------------------------------------------------------------------
-- Store settings: public read, admin update
-- -----------------------------------------------------------------------------
grant select on public.store_settings to anon, authenticated;
grant update on public.store_settings to authenticated;

create policy "settings: public read" on public.store_settings
  for select to anon, authenticated
  using (true);
create policy "settings: admin update" on public.store_settings
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

-- -----------------------------------------------------------------------------
-- Carts: owner only
-- -----------------------------------------------------------------------------
grant select, insert, delete on public.carts to authenticated;
grant select, insert, update, delete on public.cart_items to authenticated;

create policy "carts: own" on public.carts
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "cart_items: own cart" on public.cart_items
  for all to authenticated
  using (exists (
    select 1 from public.carts c where c.id = cart_id and c.user_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.carts c where c.id = cart_id and c.user_id = (select auth.uid())
  ));

-- -----------------------------------------------------------------------------
-- Orders & related: owner reads own; admin reads all and edits notes only.
-- Guests read their order through the server (secret key + access token).
-- -----------------------------------------------------------------------------
grant select on public.orders, public.order_items to authenticated;
grant update (admin_notes) on public.orders to authenticated;

create policy "orders: read own or admin" on public.orders
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

create policy "orders: admin notes" on public.orders
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "order_items: read own or admin" on public.order_items
  for select to authenticated
  using (exists (
    select 1 from public.orders o
    where o.id = order_id
      and (o.user_id = (select auth.uid()) or (select public.is_admin()))
  ));

grant select on public.order_status_history, public.stock_reservations, public.payments, public.payment_events
  to authenticated;

create policy "history: admin read" on public.order_status_history
  for select to authenticated using ((select public.is_admin()));
create policy "reservations: admin read" on public.stock_reservations
  for select to authenticated using ((select public.is_admin()));
create policy "payments: admin read" on public.payments
  for select to authenticated using ((select public.is_admin()));
create policy "payment_events: admin read" on public.payment_events
  for select to authenticated using ((select public.is_admin()));

-- Future tables must opt in explicitly.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated, public;
