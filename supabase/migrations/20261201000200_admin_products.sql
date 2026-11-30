-- =============================================================================
-- MOVILMAR · Admin product editing
-- =============================================================================
-- admin_save_product: creates or updates a product and its variants in ONE
-- transaction, so the catalog never shows a half-saved product.
--
--   * Option values must line up with the product's option names
--     (a "Color" product needs a color on every variant, and nothing else).
--   * Stock is never written here. New variants may carry `initial_stock`,
--     which is recorded as an 'initial' inventory movement (auditable).
--   * Variants left out of the payload are deleted when they have no stock
--     history, or deactivated when they do (history must be kept).
--   * Price changes are written to the admin audit log.
--
-- admin_delete_product: deletes a product that was never sold nor stocked
-- and returns its image paths so the server can remove the files.
--
-- Both are SECURITY INVOKER: writes go through the admin RLS policies, and
-- require_admin() rejects everyone else first.
-- =============================================================================

create or replace function public.admin_save_product(p_product jsonb, p_variants jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_actor      uuid := app_private.require_admin();
  v_id         uuid := nullif(p_product ->> 'id', '')::uuid;
  v_is_new     boolean := v_id is null;
  v_n1         text := nullif(trim(p_product ->> 'option1_name'), '');
  v_n2         text := nullif(trim(p_product ->> 'option2_name'), '');
  v_n3         text := nullif(trim(p_product ->> 'option3_name'), '');
  v_variant    jsonb;
  v_vid        uuid;
  v_v1         text;
  v_v2         text;
  v_v3         text;
  v_price      bigint;
  v_sale       bigint;
  v_old        record;
  v_kept       uuid[] := '{}';
  v_initial    integer;
  v_prices     jsonb := '[]'::jsonb;
  v_removed    integer := 0;
  v_disabled   integer := 0;
begin
  if jsonb_typeof(p_variants) is distinct from 'array'
     or jsonb_array_length(p_variants) not between 1 and 100 then
    raise exception 'a product needs between 1 and 100 variants' using errcode = '22023';
  end if;
  if v_n2 is not null and v_n1 is null or v_n3 is not null and v_n2 is null then
    raise exception 'options must be filled in order' using errcode = '22023';
  end if;

  -- Product row ---------------------------------------------------------------
  if v_is_new then
    insert into public.products (
      category_id, name, slug, description, brand,
      option1_name, option2_name, option3_name, is_active, is_featured)
    values (
      nullif(p_product ->> 'category_id', '')::uuid,
      trim(p_product ->> 'name'),
      p_product ->> 'slug',
      nullif(trim(p_product ->> 'description'), ''),
      nullif(trim(p_product ->> 'brand'), ''),
      v_n1, v_n2, v_n3,
      coalesce((p_product ->> 'is_active')::boolean, false),
      coalesce((p_product ->> 'is_featured')::boolean, false))
    returning id into v_id;
  else
    update public.products set
      category_id  = nullif(p_product ->> 'category_id', '')::uuid,
      name         = trim(p_product ->> 'name'),
      slug         = p_product ->> 'slug',
      description  = nullif(trim(p_product ->> 'description'), ''),
      brand        = nullif(trim(p_product ->> 'brand'), ''),
      option1_name = v_n1,
      option2_name = v_n2,
      option3_name = v_n3,
      is_active    = coalesce((p_product ->> 'is_active')::boolean, false),
      is_featured  = coalesce((p_product ->> 'is_featured')::boolean, false)
    where id = v_id;
    if not found then
      raise exception 'product % not found', v_id using errcode = 'P0002';
    end if;
  end if;

  -- Collect the ids the admin kept, then retire the others first so a
  -- re-created combination does not collide with the one it replaces.
  select coalesce(array_agg(nullif(e ->> 'id', '')::uuid), '{}')
    into v_kept
  from jsonb_array_elements(p_variants) e
  where nullif(e ->> 'id', '') is not null;

  if not v_is_new then
    with gone as (
      select v.id,
             exists (select 1 from public.inventory_movements m where m.variant_id = v.id)
          or exists (select 1 from public.stock_reservations r where r.variant_id = v.id)
             as has_history
      from public.product_variants v
      where v.product_id = v_id and not (v.id = any (v_kept))
    ),
    deleted as (
      delete from public.product_variants v
      using gone g
      where v.id = g.id and not g.has_history
      returning v.id
    ),
    disabled as (
      update public.product_variants v set is_active = false
      from gone g
      where v.id = g.id and g.has_history and v.is_active
      returning v.id
    )
    select (select count(*) from deleted), (select count(*) from disabled)
      into v_removed, v_disabled;
  end if;

  -- Variants -----------------------------------------------------------------
  for v_variant in select * from jsonb_array_elements(p_variants) loop
    v_vid   := nullif(v_variant ->> 'id', '')::uuid;
    v_v1    := nullif(trim(v_variant ->> 'option1_value'), '');
    v_v2    := nullif(trim(v_variant ->> 'option2_value'), '');
    v_v3    := nullif(trim(v_variant ->> 'option3_value'), '');
    v_price := (v_variant ->> 'price_ars_cents')::bigint;
    v_sale  := nullif(v_variant ->> 'sale_price_ars_cents', '')::bigint;

    if (v_n1 is null) <> (v_v1 is null)
       or (v_n2 is null) <> (v_v2 is null)
       or (v_n3 is null) <> (v_v3 is null) then
      raise exception 'variant % options do not match the product options',
        v_variant ->> 'sku' using errcode = '22023';
    end if;

    if v_vid is null then
      insert into public.product_variants (
        product_id, sku, option1_value, option2_value, option3_value,
        price_ars_cents, sale_price_ars_cents, low_stock_threshold, position, is_active)
      values (
        v_id, v_variant ->> 'sku', v_v1, v_v2, v_v3, v_price, v_sale,
        coalesce((v_variant ->> 'low_stock_threshold')::integer, 2),
        coalesce((v_variant ->> 'position')::integer, 0),
        coalesce((v_variant ->> 'is_active')::boolean, true))
      returning id into v_vid;

      v_initial := coalesce((v_variant ->> 'initial_stock')::integer, 0);
      if v_initial < 0 then
        raise exception 'initial stock cannot be negative' using errcode = '22023';
      elsif v_initial > 0 then
        perform public.admin_record_stock_movement(v_vid, 'initial', v_initial, 'Stock inicial');
      end if;
    else
      select price_ars_cents, sale_price_ars_cents
        into v_old
      from public.product_variants
      where id = v_vid and product_id = v_id;
      if not found then
        raise exception 'variant % does not belong to product %', v_vid, v_id
          using errcode = 'P0002';
      end if;

      update public.product_variants set
        sku                  = v_variant ->> 'sku',
        option1_value        = v_v1,
        option2_value        = v_v2,
        option3_value        = v_v3,
        price_ars_cents      = v_price,
        sale_price_ars_cents = v_sale,
        low_stock_threshold  = coalesce((v_variant ->> 'low_stock_threshold')::integer, 2),
        position             = coalesce((v_variant ->> 'position')::integer, 0),
        is_active            = coalesce((v_variant ->> 'is_active')::boolean, true)
      where id = v_vid;

      if v_old.price_ars_cents is distinct from v_price
         or v_old.sale_price_ars_cents is distinct from v_sale then
        v_prices := v_prices || jsonb_build_object(
          'variant_id', v_vid, 'sku', v_variant ->> 'sku',
          'price_before', v_old.price_ars_cents, 'price_after', v_price,
          'sale_before', v_old.sale_price_ars_cents, 'sale_after', v_sale);
      end if;
    end if;
  end loop;

  perform app_private.audit(
    v_actor,
    case when v_is_new then 'product.create' else 'product.update' end,
    'product', v_id::text,
    jsonb_build_object(
      'name', trim(p_product ->> 'name'),
      'variants', jsonb_array_length(p_variants),
      'variants_deleted', v_removed,
      'variants_deactivated', v_disabled,
      'price_changes', v_prices));

  return v_id;
end;
$$;

create or replace function public.admin_delete_product(p_product_id uuid)
returns text[]
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_actor uuid := app_private.require_admin();
  v_name  text;
  v_paths text[];
begin
  select name into v_name from public.products where id = p_product_id for update;
  if not found then
    raise exception 'product % not found', p_product_id using errcode = 'P0002';
  end if;

  if exists (select 1 from public.order_items oi where oi.product_id = p_product_id)
     or exists (
       select 1 from public.inventory_movements m
       join public.product_variants v on v.id = m.variant_id
       where v.product_id = p_product_id) then
    raise exception 'product has sales or stock history; hide it instead'
      using errcode = 'P0001', hint = 'has_history';
  end if;

  select coalesce(array_agg(storage_path), '{}') into v_paths
  from public.product_images where product_id = p_product_id;

  delete from public.products where id = p_product_id;

  perform app_private.audit(v_actor, 'product.delete', 'product', p_product_id::text,
    jsonb_build_object('name', v_name, 'images', cardinality(v_paths)));

  return v_paths;
end;
$$;

revoke all on function public.admin_save_product(jsonb, jsonb) from public, anon;
revoke all on function public.admin_delete_product(uuid) from public, anon;
grant execute on function public.admin_save_product(jsonb, jsonb) to authenticated;
grant execute on function public.admin_delete_product(uuid) to authenticated;

-- Helpers the invoker functions call.
grant execute on function app_private.audit(uuid, text, text, text, jsonb) to authenticated;
