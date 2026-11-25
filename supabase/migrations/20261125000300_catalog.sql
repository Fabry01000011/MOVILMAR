-- =============================================================================
-- MOVILMAR · Catalog: categories, products, variants and images
-- =============================================================================
-- Variant model
--   Every product has at least one variant. Price, SKU and stock live on the
--   variant, never on the product. A product without real options (e.g. a
--   charger) has a single "default" variant with all option values NULL.
--   Up to three option dimensions per product (e.g. Color / Capacidad /
--   Modelo compatible). Option names live on the product; values live on
--   the variant.
-- =============================================================================

create table public.categories (
  id          uuid primary key default gen_random_uuid(),
  parent_id   uuid references public.categories (id) on delete restrict,
  name        text not null check (char_length(name) between 1 and 80),
  slug        text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  description text check (char_length(description) <= 500),
  position    integer not null default 0,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check (parent_id is distinct from id)
);

create index categories_parent_id_idx on public.categories (parent_id);

create trigger categories_set_updated_at
  before update on public.categories
  for each row execute function app_private.set_updated_at();

create table public.products (
  id           uuid primary key default gen_random_uuid(),
  category_id  uuid references public.categories (id) on delete set null,
  name         text not null check (char_length(name) between 1 and 160),
  slug         text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  description  text check (char_length(description) <= 10000),
  brand        text check (char_length(brand) <= 80),
  option1_name text check (char_length(option1_name) between 1 and 40),
  option2_name text check (char_length(option2_name) between 1 and 40),
  option3_name text check (char_length(option3_name) between 1 and 40),
  is_active    boolean not null default false,
  is_featured  boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  -- Option dimensions are filled in order: no option2 without option1, etc.
  check (option2_name is null or option1_name is not null),
  check (option3_name is null or option2_name is not null)
);

comment on column public.products.is_active is
  'Products start hidden; the admin publishes them once data and photos are ready.';

create index products_category_id_idx on public.products (category_id);
create index products_active_featured_idx on public.products (is_featured) where is_active;

create trigger products_set_updated_at
  before update on public.products
  for each row execute function app_private.set_updated_at();

create table public.product_variants (
  id                   uuid primary key default gen_random_uuid(),
  product_id           uuid not null references public.products (id) on delete cascade,
  sku                  text not null unique check (sku ~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$'),
  option1_value        text check (char_length(option1_value) between 1 and 60),
  option2_value        text check (char_length(option2_value) between 1 and 60),
  option3_value        text check (char_length(option3_value) between 1 and 60),
  price_ars_cents      bigint not null check (price_ars_cents >= 0),
  sale_price_ars_cents bigint check (sale_price_ars_cents >= 0),
  -- Physical units held for the online channel.
  stock_on_hand        integer not null default 0 check (stock_on_hand >= 0),
  -- Units held by active checkout reservations. Available = on_hand - reserved.
  stock_reserved       integer not null default 0 check (stock_reserved >= 0),
  low_stock_threshold  integer not null default 2 check (low_stock_threshold >= 0),
  position             integer not null default 0,
  is_active            boolean not null default true,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  check (stock_reserved <= stock_on_hand),
  check (sale_price_ars_cents is null or sale_price_ars_cents < price_ars_cents),
  check (option2_value is null or option1_value is not null),
  check (option3_value is null or option2_value is not null)
);

comment on column public.product_variants.stock_on_hand is
  'Changes ONLY through inventory functions, which also write inventory_movements.';

-- One variant per option combination within a product (NULLs are equal, so
-- a product cannot have two "default" variants).
create unique index product_variants_unique_options
  on public.product_variants (product_id, option1_value, option2_value, option3_value)
  nulls not distinct;

create index product_variants_product_id_idx on public.product_variants (product_id);

create trigger product_variants_set_updated_at
  before update on public.product_variants
  for each row execute function app_private.set_updated_at();

-- Blocks direct stock edits so every change goes through the audited
-- functions (which set the `app.stock_change` flag for the transaction).
create or replace function app_private.guard_variant_stock()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (new.stock_on_hand is distinct from old.stock_on_hand
      or new.stock_reserved is distinct from old.stock_reserved)
     and coalesce(current_setting('app.stock_change', true), '') <> 'on' then
    raise exception 'stock must be changed through inventory functions'
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger product_variants_guard_stock
  before update on public.product_variants
  for each row execute function app_private.guard_variant_stock();

-- New variants always start at zero; initial stock is an audited movement.
create or replace function app_private.guard_variant_initial_stock()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (new.stock_on_hand <> 0 or new.stock_reserved <> 0)
     and coalesce(current_setting('app.stock_change', true), '') <> 'on' then
    raise exception 'new variants start with zero stock; register an initial movement'
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger product_variants_guard_initial_stock
  before insert on public.product_variants
  for each row execute function app_private.guard_variant_initial_stock();

create table public.product_images (
  id           uuid primary key default gen_random_uuid(),
  product_id   uuid not null references public.products (id) on delete cascade,
  -- Optional: an image that represents a specific variant (e.g. a color).
  variant_id   uuid references public.product_variants (id) on delete set null,
  storage_path text not null unique check (char_length(storage_path) <= 300),
  alt_text     text check (char_length(alt_text) <= 200),
  position     integer not null default 0,
  created_at   timestamptz not null default now()
);

create index product_images_product_id_idx on public.product_images (product_id, position);
