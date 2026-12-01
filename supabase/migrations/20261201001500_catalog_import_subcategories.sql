-- =============================================================================
-- Catalog import: subcategories (redefines admin_import_catalog; the original
-- lives in 20261201000600_catalog_import.sql and is left untouched).
--
-- Payload gains an optional "subcategory" per product (column "subcategoria"),
-- needed for the NEX/Nextar export (Categoría + Subcategoría). Category names
-- now match only top-level categories, so a product of "Electricidad" never
-- lands in "Ferretería > Electricidad" by accident.
-- =============================================================================

create or replace function public.admin_import_catalog(p_products jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_actor      uuid := app_private.require_admin();
  v_p          jsonb;
  v_v          jsonb;
  v_pid        uuid;
  v_vid        uuid;
  v_owner      uuid;
  v_cat        uuid;
  v_cat_name   text;
  v_sub        uuid;
  v_sub_name   text;
  v_names      text[];
  v_vals       text[];
  v_stock      integer;
  v_exists     boolean;
  v_rows       integer := 0;
  v_stats      jsonb := jsonb_build_object(
                 'products_created', 0, 'products_updated', 0,
                 'variants_created', 0, 'variants_updated', 0,
                 'categories_created', 0, 'stock_changes', 0);
begin
  if jsonb_typeof(p_products) is distinct from 'array' or jsonb_array_length(p_products) = 0 then
    raise exception 'the import is empty' using errcode = '22023';
  end if;
  select coalesce(sum(jsonb_array_length(e -> 'variants')), 0) into v_rows
  from jsonb_array_elements(p_products) e;
  if v_rows > 3000 then
    raise exception 'an import can have at most 3000 variants' using errcode = '22023';
  end if;

  for v_p in select * from jsonb_array_elements(p_products) loop
    v_names := array[
      nullif(trim(v_p -> 'option_names' ->> 0), ''),
      nullif(trim(v_p -> 'option_names' ->> 1), ''),
      nullif(trim(v_p -> 'option_names' ->> 2), '')];

    -- Category (top level) and optional subcategory, both created if missing.
    -- Names repeat across levels (e.g. "Electricidad" and "Ferretería >
    -- Electricidad"), so a name only matches top-level categories and a
    -- subcategory only matches inside its parent. An exact slug still matches
    -- any category, as before.
    v_cat := null;
    v_cat_name := nullif(trim(v_p ->> 'category'), '');
    v_sub_name := nullif(trim(v_p ->> 'subcategory'), '');
    if v_sub_name is not null and v_cat_name is null then
      raise exception 'subcategory % needs a category', v_sub_name using errcode = '22023';
    end if;
    if v_cat_name is not null then
      select c.id into v_cat from public.categories c
      where c.slug = lower(v_cat_name)
         or (c.parent_id is null and app_private.fold(c.name) = app_private.fold(v_cat_name))
      order by (c.parent_id is null) desc, (c.slug = lower(v_cat_name)) desc
      limit 1;
      if v_cat is null then
        insert into public.categories (name, slug, position)
        values (
          v_cat_name,
          trim(both '-' from regexp_replace(app_private.fold(v_cat_name), '[^a-z0-9]+', '-', 'g')),
          (select coalesce(max(position), -1) + 1 from public.categories where parent_id is null))
        returning id into v_cat;
        v_stats := jsonb_set(v_stats, '{categories_created}', to_jsonb((v_stats ->> 'categories_created')::int + 1));
      end if;

      if v_sub_name is not null then
        if exists (select 1 from public.categories where id = v_cat and parent_id is not null) then
          raise exception 'category % is itself a subcategory', v_cat_name using errcode = '22023';
        end if;
        v_sub := null;
        select c.id into v_sub from public.categories c
        where c.parent_id = v_cat and app_private.fold(c.name) = app_private.fold(v_sub_name)
        limit 1;
        if v_sub is null then
          -- Prefixed with the parent's slug: "Cintas" exists under several parents.
          insert into public.categories (name, slug, parent_id, position)
          values (
            v_sub_name,
            (select p.slug from public.categories p where p.id = v_cat) || '-' ||
              trim(both '-' from regexp_replace(app_private.fold(v_sub_name), '[^a-z0-9]+', '-', 'g')),
            v_cat,
            (select coalesce(max(position), -1) + 1 from public.categories where parent_id = v_cat))
          returning id into v_sub;
          v_stats := jsonb_set(v_stats, '{categories_created}', to_jsonb((v_stats ->> 'categories_created')::int + 1));
        end if;
        v_cat := v_sub;
      end if;
    end if;

    -- Product.
    select id into v_pid from public.products where slug = v_p ->> 'slug' for update;
    if v_pid is null then
      insert into public.products (
        name, slug, category_id, brand, description,
        option1_name, option2_name, option3_name, is_active, is_featured)
      values (
        trim(v_p ->> 'name'), v_p ->> 'slug', v_cat,
        nullif(trim(v_p ->> 'brand'), ''), nullif(trim(v_p ->> 'description'), ''),
        v_names[1], v_names[2], v_names[3],
        coalesce((v_p ->> 'is_active')::boolean, false),
        coalesce((v_p ->> 'is_featured')::boolean, false))
      returning id into v_pid;
      v_stats := jsonb_set(v_stats, '{products_created}', to_jsonb((v_stats ->> 'products_created')::int + 1));
    else
      update public.products set
        name         = trim(v_p ->> 'name'),
        category_id  = coalesce(v_cat, category_id),
        brand        = coalesce(nullif(trim(v_p ->> 'brand'), ''), brand),
        description  = coalesce(nullif(trim(v_p ->> 'description'), ''), description),
        option1_name = v_names[1],
        option2_name = v_names[2],
        option3_name = v_names[3],
        is_active    = coalesce((v_p ->> 'is_active')::boolean, is_active),
        is_featured  = coalesce((v_p ->> 'is_featured')::boolean, is_featured)
      where id = v_pid;
      v_stats := jsonb_set(v_stats, '{products_updated}', to_jsonb((v_stats ->> 'products_updated')::int + 1));
    end if;

    -- Variants.
    for v_v in select * from jsonb_array_elements(v_p -> 'variants') loop
      v_vals := array[
        nullif(trim(v_v -> 'options' ->> 0), ''),
        nullif(trim(v_v -> 'options' ->> 1), ''),
        nullif(trim(v_v -> 'options' ->> 2), '')];
      if (v_names[1] is null) <> (v_vals[1] is null)
         or (v_names[2] is null) <> (v_vals[2] is null)
         or (v_names[3] is null) <> (v_vals[3] is null) then
        raise exception 'variant % options do not match the product options', v_v ->> 'sku'
          using errcode = '22023';
      end if;
      v_stock := (v_v ->> 'stock')::integer;
      if v_stock < 0 then
        raise exception 'stock for % cannot be negative', v_v ->> 'sku' using errcode = '22023';
      end if;

      select id, product_id into v_vid, v_owner
      from public.product_variants where sku = v_v ->> 'sku';
      v_exists := found;

      if v_exists and v_owner <> v_pid then
        raise exception 'SKU % already belongs to another product', v_v ->> 'sku'
          using errcode = '23505', hint = 'sku_other_product';
      end if;

      if v_exists then
        update public.product_variants set
          option1_value        = v_vals[1],
          option2_value        = v_vals[2],
          option3_value        = v_vals[3],
          price_ars_cents      = (v_v ->> 'price_ars_cents')::bigint,
          sale_price_ars_cents = case when v_v ? 'sale_price_ars_cents' and v_v -> 'sale_price_ars_cents' <> 'null'::jsonb
                                      then (v_v ->> 'sale_price_ars_cents')::bigint
                                      else sale_price_ars_cents end
        where id = v_vid;
        v_stats := jsonb_set(v_stats, '{variants_updated}', to_jsonb((v_stats ->> 'variants_updated')::int + 1));
        if v_stock is not null and v_stock <> (select stock_on_hand from public.product_variants where id = v_vid) then
          perform public.admin_set_stock_count(v_vid, v_stock, 'Importación CSV');
          v_stats := jsonb_set(v_stats, '{stock_changes}', to_jsonb((v_stats ->> 'stock_changes')::int + 1));
        end if;
      else
        insert into public.product_variants (
          product_id, sku, option1_value, option2_value, option3_value,
          price_ars_cents, sale_price_ars_cents, position)
        values (
          v_pid, v_v ->> 'sku', v_vals[1], v_vals[2], v_vals[3],
          (v_v ->> 'price_ars_cents')::bigint,
          nullif(v_v ->> 'sale_price_ars_cents', '')::bigint,
          (select coalesce(max(position), -1) + 1 from public.product_variants where product_id = v_pid))
        returning id into v_vid;
        v_stats := jsonb_set(v_stats, '{variants_created}', to_jsonb((v_stats ->> 'variants_created')::int + 1));
        if coalesce(v_stock, 0) > 0 then
          perform public.admin_record_stock_movement(v_vid, 'initial', v_stock, 'Importación CSV');
          v_stats := jsonb_set(v_stats, '{stock_changes}', to_jsonb((v_stats ->> 'stock_changes')::int + 1));
        end if;
      end if;
    end loop;

    -- Variants not in the file must still fit the (possibly renamed) options.
    if exists (
      select 1 from public.product_variants v
      where v.product_id = v_pid
        and ((v_names[1] is null) <> (v.option1_value is null)
          or (v_names[2] is null) <> (v.option2_value is null)
          or (v_names[3] is null) <> (v.option3_value is null))
    ) then
      raise exception 'product % has variants that do not fit the new options', v_p ->> 'slug'
        using errcode = '22023', hint = 'options_changed';
    end if;
  end loop;

  perform app_private.audit(v_actor, 'catalog.import', 'catalog', 'csv', v_stats);
  return v_stats;
end;
$$;

revoke all on function public.admin_import_catalog(jsonb) from public, anon;
grant execute on function public.admin_import_catalog(jsonb) to authenticated;
