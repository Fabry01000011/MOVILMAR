-- =============================================================================
-- MOVILMAR · Commerce tables: settings, carts, orders, reservations, payments
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Store settings (single row). Public information only: everything here may
-- be shown on the storefront, including bank transfer details.
-- -----------------------------------------------------------------------------
create table public.store_settings (
  id                                boolean primary key default true check (id),
  store_name                        text not null default 'Movilmar',
  address_line                      text not null default 'Álvar Núñez Cabeza de Vaca 162',
  postal_code                       text not null default 'C1163AAD',
  city                              text not null default 'Ciudad Autónoma de Buenos Aires',
  pickup_hours                      text,
  contact_email                     text,
  whatsapp_number                   text check (whatsapp_number ~ '^[0-9]{8,15}$'),
  instagram_url                     text,
  facebook_url                      text,

  pickup_enabled                    boolean not null default true,
  shipping_enabled                  boolean not null default true,
  shipping_info                     text not null default
    'El envío se coordina por WhatsApp y se realiza mediante Uber Envíos. El costo se informa según la tarifa de la aplicación y no está incluido en el total del pedido.',

  mercadopago_enabled               boolean not null default true,
  bank_transfer_enabled             boolean not null default true,
  cash_on_pickup_enabled            boolean not null default true,

  bank_transfer_holder              text,
  bank_transfer_bank                text,
  bank_transfer_alias               text,
  bank_transfer_cbu                 text check (bank_transfer_cbu ~ '^[0-9]{22}$'),

  -- How long stock stays reserved for an unpaid order, per payment method.
  mercadopago_reservation_minutes   integer not null default 30
    check (mercadopago_reservation_minutes between 10 and 1440),
  bank_transfer_reservation_minutes integer not null default 1440
    check (bank_transfer_reservation_minutes between 60 and 10080),
  cash_reservation_minutes          integer not null default 4320
    check (cash_reservation_minutes between 60 and 20160),

  updated_at                        timestamptz not null default now()
);

insert into public.store_settings (id) values (true);

create trigger store_settings_set_updated_at
  before update on public.store_settings
  for each row execute function app_private.set_updated_at();

-- -----------------------------------------------------------------------------
-- Persistent carts (registered users). Guests keep their cart in the browser.
-- Prices are never stored in the cart: they are read at checkout time.
-- -----------------------------------------------------------------------------
create table public.carts (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null unique references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger carts_set_updated_at
  before update on public.carts
  for each row execute function app_private.set_updated_at();

create table public.cart_items (
  id         uuid primary key default gen_random_uuid(),
  cart_id    uuid not null references public.carts (id) on delete cascade,
  variant_id uuid not null references public.product_variants (id) on delete cascade,
  quantity   integer not null check (quantity between 1 and 99),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (cart_id, variant_id)
);

create trigger cart_items_set_updated_at
  before update on public.cart_items
  for each row execute function app_private.set_updated_at();

-- -----------------------------------------------------------------------------
-- Orders
-- -----------------------------------------------------------------------------
create sequence public.order_number_seq start 1001;

create table public.orders (
  id                        uuid primary key default gen_random_uuid(),
  order_number              text not null unique
                              default ('MM-' || nextval('public.order_number_seq')::text),
  user_id                   uuid references auth.users (id) on delete set null,
  -- SHA-256 (hex) of a random token sent to the buyer. Lets guests (and
  -- email links) open their order without exposing guessable identifiers.
  access_token_hash         text not null check (access_token_hash ~ '^[0-9a-f]{64}$'),

  customer_first_name       text not null check (char_length(customer_first_name) between 1 and 80),
  customer_last_name        text not null check (char_length(customer_last_name) between 1 and 80),
  customer_email            text not null check (customer_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(customer_email) <= 254),
  customer_phone            text not null check (char_length(customer_phone) between 6 and 30),

  payment_method            text not null check (payment_method in ('mercadopago', 'bank_transfer', 'cash_on_pickup')),
  delivery_method           text not null check (delivery_method in ('pickup', 'shipping')),
  shipping_address_snapshot jsonb,

  subtotal_ars_cents        bigint not null check (subtotal_ars_cents >= 0),
  -- Shipping is coordinated separately (WhatsApp + Uber Envíos) and is not
  -- charged in the checkout today. Kept for when shipping is priced online.
  shipping_ars_cents        bigint not null default 0 check (shipping_ars_cents >= 0),
  total_ars_cents           bigint not null check (total_ars_cents >= 0),

  order_status              text not null default 'pending' check (order_status in (
                              'pending', 'confirmed', 'preparing', 'ready_for_pickup',
                              'shipped', 'delivered', 'cancelled', 'expired')),
  payment_status            text not null default 'pending' check (payment_status in (
                              'pending', 'approved', 'rejected', 'cancelled', 'refunded')),

  reservation_expires_at    timestamptz not null,
  requires_review           boolean not null default false,
  review_reason             text,

  customer_notes            text check (char_length(customer_notes) <= 500),
  admin_notes               text check (char_length(admin_notes) <= 2000),

  confirmed_at              timestamptz,
  cancelled_at              timestamptz,
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now(),

  check (total_ars_cents = subtotal_ars_cents + shipping_ars_cents),
  check (payment_method <> 'cash_on_pickup' or delivery_method = 'pickup'),
  check (delivery_method = 'pickup' or shipping_address_snapshot is not null),
  check (order_status <> 'ready_for_pickup' or delivery_method = 'pickup'),
  check (order_status <> 'shipped' or delivery_method = 'shipping'),
  check (not requires_review or review_reason is not null)
);

create index orders_user_id_idx on public.orders (user_id, created_at desc);
create index orders_status_idx on public.orders (order_status, created_at desc);
create index orders_pending_expiry_idx on public.orders (reservation_expires_at)
  where order_status = 'pending';
create index orders_requires_review_idx on public.orders (created_at desc) where requires_review;

create trigger orders_set_updated_at
  before update on public.orders
  for each row execute function app_private.set_updated_at();

create table public.order_items (
  id                     uuid primary key default gen_random_uuid(),
  order_id               uuid not null references public.orders (id) on delete restrict,
  variant_id             uuid references public.product_variants (id) on delete set null,
  product_id             uuid references public.products (id) on delete set null,
  -- Historical snapshot: never changes when the catalog changes.
  product_name_snapshot  text not null,
  variant_label_snapshot text,
  sku_snapshot           text not null,
  unit_price_ars_cents   bigint not null check (unit_price_ars_cents >= 0),
  quantity               integer not null check (quantity between 1 and 99),
  line_total_ars_cents   bigint not null,
  check (line_total_ars_cents = unit_price_ars_cents * quantity)
);

create index order_items_order_id_idx on public.order_items (order_id);
create index order_items_variant_id_idx on public.order_items (variant_id);

-- -----------------------------------------------------------------------------
-- Stock reservations: units held for an order until it is paid/confirmed.
--   active    -> units counted in product_variants.stock_reserved
--   converted -> units left on_hand as an `online_sale` movement
--   expired   -> released because the order was not paid in time
--   released  -> released because the order was cancelled before confirming
--   returned  -> a converted reservation whose units came back (order_return)
-- -----------------------------------------------------------------------------
create table public.stock_reservations (
  id         uuid primary key default gen_random_uuid(),
  order_id   uuid not null references public.orders (id) on delete restrict,
  variant_id uuid not null references public.product_variants (id) on delete restrict,
  quantity   integer not null check (quantity > 0),
  status     text not null default 'active'
               check (status in ('active', 'converted', 'expired', 'released', 'returned')),
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (order_id, variant_id)
);

create index stock_reservations_active_idx
  on public.stock_reservations (expires_at) where status = 'active';

create trigger stock_reservations_set_updated_at
  before update on public.stock_reservations
  for each row execute function app_private.set_updated_at();

-- -----------------------------------------------------------------------------
-- Order status history (append-only, written by trigger)
-- -----------------------------------------------------------------------------
create table public.order_status_history (
  id         bigint generated always as identity primary key,
  order_id   uuid not null references public.orders (id) on delete restrict,
  field      text not null check (field in ('order_status', 'payment_status')),
  from_value text,
  to_value   text not null,
  actor_id   uuid references auth.users (id) on delete set null,
  actor_type text not null check (actor_type in ('admin', 'system', 'customer')),
  note       text,
  created_at timestamptz not null default now()
);

create index order_status_history_order_idx
  on public.order_status_history (order_id, created_at);

create trigger order_status_history_append_only
  before update or delete on public.order_status_history
  for each row execute function app_private.prevent_mutation();

-- -----------------------------------------------------------------------------
-- Payments: one row per provider operation (a Mercado Pago payment id, a
-- manually confirmed transfer, a cash collection).
-- -----------------------------------------------------------------------------
create table public.payments (
  id                 uuid primary key default gen_random_uuid(),
  order_id           uuid not null references public.orders (id) on delete restrict,
  provider           text not null check (provider in ('mercadopago', 'bank_transfer', 'cash')),
  status             text not null check (status in ('pending', 'approved', 'rejected', 'cancelled', 'refunded')),
  provider_status    text,
  provider_status_detail text,
  external_id        text,
  amount_ars_cents   bigint not null check (amount_ars_cents >= 0),
  provider_payload   jsonb,
  confirmed_by       uuid references auth.users (id) on delete set null,
  approved_at        timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  check (provider <> 'mercadopago' or external_id is not null)
);

create unique index payments_provider_external_id_key
  on public.payments (provider, external_id) where external_id is not null;
create index payments_order_id_idx on public.payments (order_id);

create trigger payments_set_updated_at
  before update on public.payments
  for each row execute function app_private.set_updated_at();

-- -----------------------------------------------------------------------------
-- Webhook inbox. Every notification is stored before processing so that
-- duplicates are detected (unique dedupe_key) and failures can be retried
-- by the reconciliation job.
-- -----------------------------------------------------------------------------
create table public.payment_events (
  id            bigint generated always as identity primary key,
  provider      text not null check (provider in ('mercadopago')),
  dedupe_key    text not null,
  topic         text not null,
  resource_id   text not null,
  payload       jsonb not null,
  received_at   timestamptz not null default now(),
  processed_at  timestamptz,
  attempts      integer not null default 0,
  last_error    text,
  unique (provider, dedupe_key)
);

create index payment_events_unprocessed_idx
  on public.payment_events (received_at) where processed_at is null;
