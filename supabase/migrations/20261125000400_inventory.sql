-- =============================================================================
-- MOVILMAR · Inventory: audited movements and manual adjustments
-- =============================================================================
-- The online stock is independent from the physical point of sale. Any
-- in-store sale that affects online availability must be registered here by
-- the admin as an `adjustment` or `in_store_sale`.
--
-- Reservations do NOT create movements: they only move units between
-- "available" and "reserved". A movement is written when on_hand changes.
-- =============================================================================

create table public.inventory_movements (
  id              bigint generated always as identity primary key,
  variant_id      uuid not null references public.product_variants (id) on delete restrict,
  movement_type   text not null check (movement_type in (
                    'initial',          -- first load of stock
                    'restock',          -- supplier replenishment
                    'adjustment',       -- count difference (+/-)
                    'loss',             -- damage, theft, defect
                    'in_store_sale',    -- sold at the physical store
                    'online_sale',      -- confirmed online order
                    'order_return'      -- cancelled/returned online order
                  )),
  quantity_delta  integer not null check (quantity_delta <> 0),
  on_hand_before  integer not null check (on_hand_before >= 0),
  on_hand_after   integer not null check (on_hand_after >= 0),
  reference_type  text check (reference_type in ('order', 'csv_import', 'manual')),
  reference_id    text,
  reason          text check (char_length(reason) <= 300),
  created_by      uuid references auth.users (id) on delete set null,
  created_at      timestamptz not null default now(),
  check (on_hand_after = on_hand_before + quantity_delta),
  -- Direction must match the movement type.
  check (
    (movement_type in ('initial', 'restock', 'order_return') and quantity_delta > 0)
    or (movement_type in ('loss', 'in_store_sale', 'online_sale') and quantity_delta < 0)
    or movement_type = 'adjustment'
  )
);

create index inventory_movements_variant_idx
  on public.inventory_movements (variant_id, created_at desc);

create trigger inventory_movements_append_only
  before update or delete on public.inventory_movements
  for each row execute function app_private.prevent_mutation();

-- -----------------------------------------------------------------------------
-- Core primitive: change on_hand for a variant and record the movement.
-- Caller must already hold the row lock (or this acquires it).
-- -----------------------------------------------------------------------------
create or replace function app_private.apply_stock_movement(
  p_variant_id     uuid,
  p_movement_type  text,
  p_delta          integer,
  p_reference_type text,
  p_reference_id   text,
  p_reason         text,
  p_actor          uuid
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_on_hand  integer;
  v_reserved integer;
begin
  select stock_on_hand, stock_reserved
    into v_on_hand, v_reserved
  from public.product_variants
  where id = p_variant_id
  for update;

  if not found then
    raise exception 'variant % not found', p_variant_id using errcode = 'P0002';
  end if;

  -- Never let on_hand drop below what is promised to open checkouts.
  if v_on_hand + p_delta < v_reserved then
    raise exception 'insufficient stock for variant % (on hand %, reserved %, delta %)',
      p_variant_id, v_on_hand, v_reserved, p_delta
      using errcode = 'P0001';
  end if;

  perform set_config('app.stock_change', 'on', true);
  update public.product_variants
     set stock_on_hand = v_on_hand + p_delta
   where id = p_variant_id;
  perform set_config('app.stock_change', 'off', true);

  insert into public.inventory_movements (
    variant_id, movement_type, quantity_delta, on_hand_before, on_hand_after,
    reference_type, reference_id, reason, created_by
  ) values (
    p_variant_id, p_movement_type, p_delta, v_on_hand, v_on_hand + p_delta,
    p_reference_type, p_reference_id, p_reason, p_actor
  );

  return v_on_hand + p_delta;
end;
$$;

-- -----------------------------------------------------------------------------
-- Admin RPC: manual stock movement from the backoffice.
-- Returns the new on_hand value.
-- -----------------------------------------------------------------------------
create or replace function public.admin_record_stock_movement(
  p_variant_id    uuid,
  p_movement_type text,
  p_quantity      integer,
  p_reason        text default null
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := app_private.require_admin();
  v_delta integer;
  v_result integer;
begin
  if p_movement_type not in ('initial', 'restock', 'adjustment', 'loss', 'in_store_sale') then
    raise exception 'movement type % cannot be recorded manually', p_movement_type
      using errcode = '22023';
  end if;

  if p_quantity is null or p_quantity = 0 then
    raise exception 'quantity must be non-zero' using errcode = '22023';
  end if;

  -- Callers pass a positive quantity for directional types; `adjustment`
  -- takes the signed delta as-is.
  v_delta := case
    when p_movement_type in ('initial', 'restock') then abs(p_quantity)
    when p_movement_type in ('loss', 'in_store_sale') then -abs(p_quantity)
    else p_quantity
  end;

  if p_movement_type = 'adjustment' and nullif(trim(p_reason), '') is null then
    raise exception 'adjustments require a reason' using errcode = '22023';
  end if;

  v_result := app_private.apply_stock_movement(
    p_variant_id, p_movement_type, v_delta, 'manual', null, p_reason, v_actor
  );

  perform app_private.audit(
    v_actor, 'stock.' || p_movement_type, 'product_variant', p_variant_id::text,
    jsonb_build_object('delta', v_delta, 'on_hand_after', v_result, 'reason', p_reason)
  );

  return v_result;
end;
$$;

revoke all on function public.admin_record_stock_movement(uuid, text, integer, text) from public;
grant execute on function public.admin_record_stock_movement(uuid, text, integer, text) to authenticated;
