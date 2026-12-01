-- =============================================================================
-- Mercado Pago edge cases (redefines payments_apply_mercadopago; the original
-- lives in 20261125000600_commerce_functions.sql and is left untouched).
--
-- 1. A second, different approved payment on an already-paid order (customer
--    paid twice) used to be stored silently. It now flags the order so the
--    store refunds the extra charge. Stock is still taken only once.
-- 2. Refunding that duplicate used to mark the whole order refunded. Now the
--    order is un-paid only when no other approved payment remains.
-- =============================================================================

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
    elsif v_order.payment_status = 'approved' then
      -- Already paid. A different approved payment means the customer was
      -- charged twice (e.g. two tabs): stock is not taken again, but someone
      -- must refund it. Replays of the same payment fall through silently.
      if exists (
        select 1 from public.payments p
        where p.order_id = p_order_id and p.provider = 'mercadopago'
          and p.status = 'approved' and p.external_id <> p_external_id
      ) then
        perform app_private.flag_order_for_review(p_order_id,
          format('Pago duplicado aprobado en Mercado Pago (%s): reembolsar el excedente', p_external_id));
      end if;
    else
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
    -- Only the loss of the last approved payment un-pays the order; refunding
    -- a duplicate charge leaves it paid (and needs no review).
    if not exists (
      select 1 from public.payments p
      where p.order_id = p_order_id and p.provider = 'mercadopago'
        and p.status = 'approved' and p.external_id <> p_external_id
    ) then
      if v_order.payment_status = 'approved' then
        update public.orders set payment_status = 'refunded' where id = p_order_id;
      end if;
      perform app_private.flag_order_for_review(p_order_id,
        'Mercado Pago informó reembolso o contracargo: ' || p_status);
    end if;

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
