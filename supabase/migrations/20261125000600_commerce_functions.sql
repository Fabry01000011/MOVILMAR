-- =============================================================================
-- MOVILMAR · Commerce functions: order state machine, reservations, payments
-- =============================================================================
-- All stock-changing logic lives here, inside single transactions, so the
-- application can never leave orders, reservations and stock out of sync.
--
-- Locking order (to avoid deadlocks): orders row first, then variant rows
-- sorted by id.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- State machine guard for orders
-- -----------------------------------------------------------------------------
create or replace function app_private.order_status_transition_allowed(
  p_from text, p_to text
)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case p_from
    when 'pending'          then p_to in ('confirmed', 'cancelled', 'expired')
    when 'expired'          then p_to in ('confirmed', 'cancelled')
    when 'confirmed'        then p_to in ('preparing', 'cancelled')
    when 'preparing'        then p_to in ('ready_for_pickup', 'shipped', 'cancelled')
    when 'ready_for_pickup' then p_to in ('delivered', 'cancelled')
    when 'shipped'          then p_to in ('delivered')
    else false -- delivered, cancelled: terminal
  end;
$$;

create or replace function app_private.payment_status_transition_allowed(
  p_from text, p_to text
)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case p_from
    when 'pending'   then p_to in ('approved', 'rejected', 'cancelled')
    -- A buyer may retry inside Mercado Pago after a rejection.
    when 'rejected'  then p_to in ('approved', 'pending', 'cancelled')
    when 'cancelled' then p_to in ('approved', 'pending')
    when 'approved'  then p_to in ('refunded')
    else false -- refunded: terminal
  end;
$$;

-- Status columns may only change inside the commerce functions below (which
-- set `app.order_change`), so stock side effects can never be skipped.
create or replace function app_private.guard_order_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.order_status is distinct from old.order_status
     or new.payment_status is distinct from old.payment_status
     or new.reservation_expires_at is distinct from old.reservation_expires_at
     or new.total_ars_cents is distinct from old.total_ars_cents
     or new.subtotal_ars_cents is distinct from old.subtotal_ars_cents
     or new.user_id is distinct from old.user_id
     or new.access_token_hash is distinct from old.access_token_hash then
    if coalesce(current_setting('app.order_change', true), '') <> 'on' then
      raise exception 'order status and totals change only through commerce functions'
        using errcode = 'P0001';
    end if;
  end if;

  if new.order_status is distinct from old.order_status
     and not app_private.order_status_transition_allowed(old.order_status, new.order_status) then
    raise exception 'invalid order status transition % -> %', old.order_status, new.order_status
      using errcode = 'P0001';
  end if;

  if new.payment_status is distinct from old.payment_status
     and not app_private.payment_status_transition_allowed(old.payment_status, new.payment_status) then
    raise exception 'invalid payment status transition % -> %', old.payment_status, new.payment_status
      using errcode = 'P0001';
  end if;

  return new;
end;
$$;

create trigger orders_guard_update
  before update on public.orders
  for each row execute function app_private.guard_order_update();

create or replace function app_private.record_order_history()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor_type text := coalesce(nullif(current_setting('app.actor_type', true), ''), 'system');
  v_note       text := nullif(current_setting('app.status_note', true), '');
  v_actor      uuid := (select auth.uid());
begin
  if new.order_status is distinct from old.order_status then
    insert into public.order_status_history (order_id, field, from_value, to_value, actor_id, actor_type, note)
    values (new.id, 'order_status', old.order_status, new.order_status, v_actor, v_actor_type, v_note);
  end if;
  if new.payment_status is distinct from old.payment_status then
    insert into public.order_status_history (order_id, field, from_value, to_value, actor_id, actor_type, note)
    values (new.id, 'payment_status', old.payment_status, new.payment_status, v_actor, v_actor_type, v_note);
  end if;
  return null;
end;
$$;

create trigger orders_record_history
  after update on public.orders
  for each row execute function app_private.record_order_history();

create or replace function app_private.record_order_created()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.order_status_history (order_id, field, from_value, to_value, actor_type)
  values (new.id, 'order_status', null, new.order_status, 'customer');
  return null;
end;
$$;

create trigger orders_record_created
  after insert on public.orders
  for each row execute function app_private.record_order_created();

-- Sets transaction-local context consumed by the triggers above.
create or replace function app_private.begin_order_change(
  p_actor_type text, p_note text
)
returns void
language sql
set search_path = ''
as $$
  select set_config('app.order_change', 'on', true),
         set_config('app.actor_type', p_actor_type, true),
         set_config('app.status_note', coalesce(p_note, ''), true);
$$;

-- -----------------------------------------------------------------------------
-- Reservation primitives (callers hold the order row lock)
-- -----------------------------------------------------------------------------

-- active -> converted: units leave on_hand as an online sale.
create or replace function app_private.convert_reservations(
  p_order_id uuid, p_actor uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  v_order_number text;
begin
  select order_number into v_order_number from public.orders where id = p_order_id;

  for r in
    select sr.id, sr.variant_id, sr.quantity
    from public.stock_reservations sr
    where sr.order_id = p_order_id and sr.status = 'active'
    order by sr.variant_id
  loop
    perform 1 from public.product_variants where id = r.variant_id for update;

    perform set_config('app.stock_change', 'on', true);
    update public.product_variants
       set stock_reserved = stock_reserved - r.quantity
     where id = r.variant_id;
    perform set_config('app.stock_change', 'off', true);

    perform app_private.apply_stock_movement(
      r.variant_id, 'online_sale', -r.quantity, 'order', v_order_number, null, p_actor
    );

    update public.stock_reservations set status = 'converted' where id = r.id;
  end loop;
end;
$$;

-- active -> expired | released: units go back to available.
create or replace function app_private.release_reservations(
  p_order_id uuid, p_new_status text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
begin
  if p_new_status not in ('expired', 'released') then
    raise exception 'invalid release status %', p_new_status;
  end if;

  for r in
    select sr.id, sr.variant_id, sr.quantity
    from public.stock_reservations sr
    where sr.order_id = p_order_id and sr.status = 'active'
    order by sr.variant_id
  loop
    perform 1 from public.product_variants where id = r.variant_id for update;

    perform set_config('app.stock_change', 'on', true);
    update public.product_variants
       set stock_reserved = stock_reserved - r.quantity
     where id = r.variant_id;
    perform set_config('app.stock_change', 'off', true);

    update public.stock_reservations set status = p_new_status where id = r.id;
  end loop;
end;
$$;

-- converted -> returned: units come back on_hand (cancelled after confirming).
create or replace function app_private.return_converted_stock(
  p_order_id uuid, p_actor uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  v_order_number text;
begin
  select order_number into v_order_number from public.orders where id = p_order_id;

  for r in
    select sr.id, sr.variant_id, sr.quantity
    from public.stock_reservations sr
    where sr.order_id = p_order_id and sr.status = 'converted'
    order by sr.variant_id
  loop
    perform app_private.apply_stock_movement(
      r.variant_id, 'order_return', r.quantity, 'order', v_order_number,
      'Pedido cancelado', p_actor
    );
    update public.stock_reservations set status = 'returned' where id = r.id;
  end loop;
end;
$$;

-- expired -> converted, if every unit is still available. All or nothing:
-- returns false (and changes nothing) when any variant lacks stock.
create or replace function app_private.try_convert_expired_reservations(
  p_order_id uuid, p_actor uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  v_order_number text;
begin
  select order_number into v_order_number from public.orders where id = p_order_id;

  begin
    for r in
      select sr.id, sr.variant_id, sr.quantity
      from public.stock_reservations sr
      where sr.order_id = p_order_id and sr.status = 'expired'
      order by sr.variant_id
    loop
      -- apply_stock_movement refuses to dip into units reserved by others.
      perform app_private.apply_stock_movement(
        r.variant_id, 'online_sale', -r.quantity, 'order', v_order_number,
        'Pago aprobado después de vencer la reserva', p_actor
      );
      update public.stock_reservations set status = 'converted' where id = r.id;
    end loop;
  exception
    when sqlstate 'P0001' then
      -- Rolls back to the implicit savepoint of this block.
      return false;
  end;

  return true;
end;
$$;

-- -----------------------------------------------------------------------------
-- Central status change with stock side effects. Caller holds the order lock
-- and has called begin_order_change().
-- -----------------------------------------------------------------------------
create or replace function app_private.transition_order(
  p_order_id uuid, p_to text, p_actor uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders;
begin
  select * into v_order from public.orders where id = p_order_id;

  if v_order.order_status = p_to then
    return; -- idempotent
  end if;

  if not app_private.order_status_transition_allowed(v_order.order_status, p_to) then
    raise exception 'invalid order status transition % -> %', v_order.order_status, p_to
      using errcode = 'P0001';
  end if;

  if p_to = 'confirmed' then
    if v_order.order_status = 'expired' then
      if not app_private.try_convert_expired_reservations(p_order_id, p_actor) then
        raise exception 'stock is no longer available for order %', v_order.order_number
          using errcode = 'P0001';
      end if;
    else
      perform app_private.convert_reservations(p_order_id, p_actor);
    end if;
    update public.orders
       set order_status = 'confirmed', confirmed_at = now()
     where id = p_order_id;

  elsif p_to = 'cancelled' then
    perform app_private.release_reservations(p_order_id, 'released');
    perform app_private.return_converted_stock(p_order_id, p_actor);
    update public.orders
       set order_status = 'cancelled', cancelled_at = now()
     where id = p_order_id;

  elsif p_to = 'expired' then
    perform app_private.release_reservations(p_order_id, 'expired');
    update public.orders set order_status = 'expired' where id = p_order_id;

  else
    update public.orders set order_status = p_to where id = p_order_id;
  end if;
end;
$$;

create or replace function app_private.flag_order_for_review(
  p_order_id uuid, p_reason text
)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.orders
     set requires_review = true,
         review_reason = case
           when review_reason is null then p_reason
           else review_reason || E'\n' || p_reason
         end
   where id = p_order_id;
$$;

-- -----------------------------------------------------------------------------
-- Checkout: create order + reserve stock atomically.
-- Called ONLY by the server with the secret key, after validating input with
-- Zod and resolving the user id from the verified session. Prices come from
-- the database; the browser only sends variant ids and quantities.
-- -----------------------------------------------------------------------------
create or replace function public.checkout_create_order(
  p_user_id           uuid,
  p_access_token_hash text,
  p_customer          jsonb,
  p_items             jsonb,
  p_payment_method    text,
  p_delivery_method   text,
  p_shipping_address  jsonb default null,
  p_customer_notes    text default null
)
returns table (
  order_id               uuid,
  order_number           text,
  total_ars_cents        bigint,
  reservation_expires_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_settings     public.store_settings;
  v_requested    integer;
  v_found        integer;
  v_minutes      integer;
  v_expires_at   timestamptz;
  v_subtotal     bigint := 0;
  v_order        public.orders;
  r              record;
begin
  select * into v_settings from public.store_settings where id;

  -- Channel availability -------------------------------------------------------
  if (p_payment_method = 'mercadopago' and not v_settings.mercadopago_enabled)
     or (p_payment_method = 'bank_transfer' and not v_settings.bank_transfer_enabled)
     or (p_payment_method = 'cash_on_pickup' and not v_settings.cash_on_pickup_enabled) then
    raise exception 'payment method % is not available', p_payment_method using errcode = '22023';
  end if;

  if (p_delivery_method = 'pickup' and not v_settings.pickup_enabled)
     or (p_delivery_method = 'shipping' and not v_settings.shipping_enabled) then
    raise exception 'delivery method % is not available', p_delivery_method using errcode = '22023';
  end if;

  -- Items: aggregate duplicates, bound the request ---------------------------
  if jsonb_typeof(p_items) <> 'array' then
    raise exception 'items must be an array' using errcode = '22023';
  end if;

  drop table if exists pg_temp.tmp_checkout_items, pg_temp.tmp_checkout_lines;

  create temporary table tmp_checkout_items on commit drop as
  select (e ->> 'variant_id')::uuid as variant_id,
         sum((e ->> 'quantity')::integer)::integer as quantity
  from jsonb_array_elements(p_items) e
  group by 1;

  select count(*) into v_requested from tmp_checkout_items;
  if v_requested = 0 or v_requested > 50 then
    raise exception 'an order must have between 1 and 50 distinct items' using errcode = '22023';
  end if;
  if exists (select 1 from tmp_checkout_items where variant_id is null or quantity is null or quantity < 1 or quantity > 99) then
    raise exception 'invalid item quantity' using errcode = '22023';
  end if;

  -- Lock variants in a stable order, then read them ---------------------------
  perform 1
  from public.product_variants v
  where v.id in (select variant_id from tmp_checkout_items)
  order by v.id
  for update of v;

  create temporary table tmp_checkout_lines on commit drop as
  select v.id as variant_id,
         v.product_id,
         p.name as product_name,
         nullif(concat_ws(' / ', v.option1_value, v.option2_value, v.option3_value), '') as variant_label,
         v.sku,
         coalesce(v.sale_price_ars_cents, v.price_ars_cents) as unit_price,
         i.quantity,
         (v.stock_on_hand - v.stock_reserved) as available,
         (v.is_active and p.is_active) as purchasable
  from tmp_checkout_items i
  join public.product_variants v on v.id = i.variant_id
  join public.products p on p.id = v.product_id
  order by v.id;

  select count(*) into v_found from tmp_checkout_lines;
  if v_found <> v_requested then
    raise exception 'some products do not exist' using errcode = 'P0002';
  end if;

  for r in select * from tmp_checkout_lines loop
    if not r.purchasable then
      raise exception 'product % is not available', r.sku using errcode = 'P0001';
    end if;
    if r.available < r.quantity then
      raise exception 'insufficient stock for %', r.sku using errcode = 'P0001';
    end if;
    v_subtotal := v_subtotal + r.unit_price * r.quantity;
  end loop;

  -- Create the order ---------------------------------------------------------
  v_minutes := case p_payment_method
    when 'mercadopago'    then v_settings.mercadopago_reservation_minutes
    when 'bank_transfer'  then v_settings.bank_transfer_reservation_minutes
    when 'cash_on_pickup' then v_settings.cash_reservation_minutes
  end;
  v_expires_at := now() + make_interval(mins => v_minutes);

  insert into public.orders (
    user_id, access_token_hash,
    customer_first_name, customer_last_name, customer_email, customer_phone,
    payment_method, delivery_method, shipping_address_snapshot,
    subtotal_ars_cents, shipping_ars_cents, total_ars_cents,
    reservation_expires_at, customer_notes
  ) values (
    p_user_id, p_access_token_hash,
    trim(p_customer ->> 'first_name'), trim(p_customer ->> 'last_name'),
    lower(trim(p_customer ->> 'email')), trim(p_customer ->> 'phone'),
    p_payment_method, p_delivery_method,
    case when p_delivery_method = 'shipping' then p_shipping_address end,
    v_subtotal, 0, v_subtotal,
    v_expires_at, nullif(trim(p_customer_notes), '')
  )
  returning * into v_order;

  insert into public.order_items (
    order_id, variant_id, product_id, product_name_snapshot, variant_label_snapshot,
    sku_snapshot, unit_price_ars_cents, quantity, line_total_ars_cents
  )
  select v_order.id, l.variant_id, l.product_id, l.product_name, l.variant_label,
         l.sku, l.unit_price, l.quantity, l.unit_price * l.quantity
  from tmp_checkout_lines l;

  insert into public.stock_reservations (order_id, variant_id, quantity, expires_at)
  select v_order.id, l.variant_id, l.quantity, v_expires_at
  from tmp_checkout_lines l;

  perform set_config('app.stock_change', 'on', true);
  update public.product_variants v
     set stock_reserved = v.stock_reserved + l.quantity
    from tmp_checkout_lines l
   where v.id = l.variant_id;
  perform set_config('app.stock_change', 'off', true);

  return query
    select v_order.id, v_order.order_number, v_order.total_ars_cents, v_order.reservation_expires_at;
end;
$$;

revoke all on function public.checkout_create_order(uuid, text, jsonb, jsonb, text, text, jsonb, text) from public, anon, authenticated;
grant execute on function public.checkout_create_order(uuid, text, jsonb, jsonb, text, text, jsonb, text) to service_role;

-- -----------------------------------------------------------------------------
-- Mercado Pago: apply a VERIFIED payment state (the server fetched it from the
-- Mercado Pago API; webhook bodies are never trusted directly). Idempotent.
-- -----------------------------------------------------------------------------
create or replace function public.payments_apply_mercadopago(
  p_order_id      uuid,
  p_external_id   text,
  p_status        text,
  p_status_detail text,
  p_amount_cents  bigint,
  p_payload       jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order  public.orders;
  v_status text;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'order % not found', p_order_id using errcode = 'P0002';
  end if;

  if v_order.payment_method <> 'mercadopago' then
    raise exception 'order % is not a Mercado Pago order', v_order.order_number using errcode = '22023';
  end if;

  -- Map provider statuses to ours.
  v_status := case p_status
    when 'approved'     then 'approved'
    when 'rejected'     then 'rejected'
    when 'cancelled'    then 'cancelled'
    when 'refunded'     then 'refunded'
    when 'charged_back' then 'refunded'
    else 'pending' -- pending, in_process, authorized, in_mediation
  end;

  insert into public.payments (
    order_id, provider, status, provider_status, provider_status_detail,
    external_id, amount_ars_cents, provider_payload, approved_at
  ) values (
    p_order_id, 'mercadopago', v_status, p_status, p_status_detail,
    p_external_id, p_amount_cents, p_payload,
    case when v_status = 'approved' then now() end
  )
  on conflict (provider, external_id) where external_id is not null do update
    set status = excluded.status,
        provider_status = excluded.provider_status,
        provider_status_detail = excluded.provider_status_detail,
        amount_ars_cents = excluded.amount_ars_cents,
        provider_payload = excluded.provider_payload,
        approved_at = coalesce(public.payments.approved_at, excluded.approved_at);

  perform app_private.begin_order_change('system', 'Mercado Pago: ' || p_status);

  if v_status = 'approved' then
    if p_amount_cents <> v_order.total_ars_cents then
      perform app_private.flag_order_for_review(p_order_id,
        format('Monto aprobado (%s) distinto del total (%s)', p_amount_cents, v_order.total_ars_cents));
    elsif v_order.payment_status <> 'approved' then
      update public.orders set payment_status = 'approved' where id = p_order_id;

      if v_order.order_status = 'pending' then
        perform app_private.transition_order(p_order_id, 'confirmed', null);
      elsif v_order.order_status = 'expired' then
        if app_private.try_convert_expired_reservations(p_order_id, null) then
          update public.orders set order_status = 'confirmed', confirmed_at = now() where id = p_order_id;
        else
          perform app_private.flag_order_for_review(p_order_id,
            'Pago aprobado con la reserva vencida y sin stock disponible: reembolsar o reponer');
        end if;
      elsif v_order.order_status = 'cancelled' then
        perform app_private.flag_order_for_review(p_order_id,
          'Pago aprobado sobre un pedido cancelado: reembolsar');
      end if;
    end if;

  elsif v_status = 'refunded' then
    if v_order.payment_status = 'approved' then
      update public.orders set payment_status = 'refunded' where id = p_order_id;
    end if;
    perform app_private.flag_order_for_review(p_order_id,
      'Mercado Pago informó reembolso o contracargo: ' || p_status);

  elsif v_status in ('rejected', 'cancelled') then
    -- Keep the reservation: the buyer can retry until it expires.
    if v_order.payment_status in ('pending', 'rejected', 'cancelled')
       and v_order.payment_status <> v_status then
      update public.orders set payment_status = v_status where id = p_order_id;
    end if;
  end if;

  select * into v_order from public.orders where id = p_order_id;
  return jsonb_build_object(
    'order_number', v_order.order_number,
    'order_status', v_order.order_status,
    'payment_status', v_order.payment_status,
    'requires_review', v_order.requires_review
  );
end;
$$;

revoke all on function public.payments_apply_mercadopago(uuid, text, text, text, bigint, jsonb) from public, anon, authenticated;
grant execute on function public.payments_apply_mercadopago(uuid, text, text, text, bigint, jsonb) to service_role;

-- -----------------------------------------------------------------------------
-- Reconciliation: expire unpaid orders whose reservation ran out.
-- Run periodically (cron). Safe to run concurrently thanks to SKIP LOCKED.
-- -----------------------------------------------------------------------------
create or replace function public.expire_stale_reservations()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id    uuid;
  v_count integer := 0;
begin
  perform app_private.begin_order_change('system', 'Reserva vencida sin pago');

  for v_id in
    select o.id
    from public.orders o
    where o.order_status = 'pending'
      and o.payment_status <> 'approved'
      and o.reservation_expires_at < now()
    order by o.reservation_expires_at
    for update skip locked
  loop
    perform app_private.transition_order(v_id, 'expired', null);
    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;

revoke all on function public.expire_stale_reservations() from public, anon, authenticated;
grant execute on function public.expire_stale_reservations() to service_role;

-- -----------------------------------------------------------------------------
-- Admin RPCs
-- -----------------------------------------------------------------------------
create or replace function public.admin_update_order_status(
  p_order_id uuid, p_status text, p_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := app_private.require_admin();
  v_order public.orders;
  v_from  text;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'order % not found', p_order_id using errcode = 'P0002';
  end if;
  v_from := v_order.order_status;

  -- Only cash-on-pickup orders may be confirmed before being paid. Transfers
  -- go through admin_confirm_manual_payment; Mercado Pago through webhooks.
  if p_status = 'confirmed'
     and v_order.payment_method <> 'cash_on_pickup'
     and v_order.payment_status <> 'approved' then
    raise exception 'order % has no approved payment', v_order.order_number
      using errcode = 'P0001';
  end if;

  perform app_private.begin_order_change('admin', p_note);
  perform app_private.transition_order(p_order_id, p_status, v_actor);

  perform app_private.audit(v_actor, 'order.status', 'order', p_order_id::text,
    jsonb_build_object('from', v_from, 'to', p_status, 'note', p_note));
end;
$$;

revoke all on function public.admin_update_order_status(uuid, text, text) from public, anon;
grant execute on function public.admin_update_order_status(uuid, text, text) to authenticated;

-- Bank transfer verified in the bank account, or cash collected at pickup.
create or replace function public.admin_confirm_manual_payment(
  p_order_id uuid, p_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := app_private.require_admin();
  v_order public.orders;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'order % not found', p_order_id using errcode = 'P0002';
  end if;
  if v_order.payment_method not in ('bank_transfer', 'cash_on_pickup') then
    raise exception 'only transfer or cash payments are confirmed manually' using errcode = '22023';
  end if;
  if v_order.payment_status = 'approved' then
    return; -- idempotent
  end if;
  if v_order.order_status = 'cancelled' then
    raise exception 'cannot confirm payment of a cancelled order' using errcode = 'P0001';
  end if;

  insert into public.payments (order_id, provider, status, amount_ars_cents, confirmed_by, approved_at)
  values (
    p_order_id,
    case v_order.payment_method when 'bank_transfer' then 'bank_transfer' else 'cash' end,
    'approved', v_order.total_ars_cents, v_actor, now()
  );

  perform app_private.begin_order_change('admin', p_note);
  update public.orders set payment_status = 'approved' where id = p_order_id;

  if v_order.order_status in ('pending', 'expired') then
    perform app_private.transition_order(p_order_id, 'confirmed', v_actor);
  end if;

  perform app_private.audit(v_actor, 'payment.manual_confirm', 'order', p_order_id::text,
    jsonb_build_object('method', v_order.payment_method, 'amount', v_order.total_ars_cents, 'note', p_note));
end;
$$;

revoke all on function public.admin_confirm_manual_payment(uuid, text) from public, anon;
grant execute on function public.admin_confirm_manual_payment(uuid, text) to authenticated;

-- The refund itself is done by the admin in Mercado Pago (or by transfer);
-- this records it.
create or replace function public.admin_mark_payment_refunded(
  p_order_id uuid, p_note text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := app_private.require_admin();
  v_status text;
begin
  if nullif(trim(p_note), '') is null then
    raise exception 'a note describing the refund is required' using errcode = '22023';
  end if;

  select payment_status into v_status from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'order % not found', p_order_id using errcode = 'P0002';
  end if;
  if v_status <> 'approved' then
    raise exception 'only approved payments can be refunded' using errcode = 'P0001';
  end if;

  perform app_private.begin_order_change('admin', p_note);
  update public.orders set payment_status = 'refunded' where id = p_order_id;
  update public.payments set status = 'refunded'
   where order_id = p_order_id and status = 'approved';

  perform app_private.audit(v_actor, 'payment.refunded', 'order', p_order_id::text,
    jsonb_build_object('note', p_note));
end;
$$;

revoke all on function public.admin_mark_payment_refunded(uuid, text) from public, anon;
grant execute on function public.admin_mark_payment_refunded(uuid, text) to authenticated;

create or replace function public.admin_resolve_review(
  p_order_id uuid, p_note text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := app_private.require_admin();
begin
  update public.orders
     set requires_review = false,
         review_reason = null,
         admin_notes = left(concat_ws(E'\n', admin_notes, 'Revisión resuelta: ' || p_note), 2000)
   where id = p_order_id;
  if not found then
    raise exception 'order % not found', p_order_id using errcode = 'P0002';
  end if;

  perform app_private.audit(v_actor, 'order.review_resolved', 'order', p_order_id::text,
    jsonb_build_object('note', p_note));
end;
$$;

revoke all on function public.admin_resolve_review(uuid, text) from public, anon;
grant execute on function public.admin_resolve_review(uuid, text) to authenticated;

-- Internal functions are never callable through the API.
revoke all on all functions in schema app_private from public, anon, authenticated;
