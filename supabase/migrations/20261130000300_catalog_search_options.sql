-- =============================================================================
-- MOVILMAR · Catalog search also matches variant options and category names
-- =============================================================================
-- Buyers search "vidrio iphone 15" or "funda samsung": the model or color
-- lives in variant option values and the kind of product in the category
-- name, not always in the product name. Same signature and behavior otherwise.
-- =============================================================================

create or replace function public.catalog_search(
  p_query           text    default null,
  p_category_slug   text    default null,
  p_min_price_cents bigint  default null,
  p_max_price_cents bigint  default null,
  p_only_available  boolean default false,
  p_featured_only   boolean default false,
  p_sort            text    default 'featured',
  p_limit           integer default 24,
  p_offset          integer default 0
)
returns table (
  id                uuid,
  slug              text,
  name              text,
  brand             text,
  category_slug     text,
  category_name     text,
  price_from_cents  bigint,
  list_price_cents  bigint,
  has_sale          boolean,
  has_price_range   boolean,
  available_units   integer,
  variant_count     integer,
  cover_image_path  text,
  is_featured       boolean,
  created_at        timestamptz,
  total_count       bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  with words as (
    -- Escape LIKE wildcards so user input is matched literally.
    select replace(replace(replace(w, '\', '\\'), '%', '\%'), '_', '\_') as word
    from regexp_split_to_table(app_private.fold(trim(coalesce(p_query, ''))), '\s+') as w
    where w <> ''
  ),
  variant_stats as (
    select
      v.product_id,
      min(coalesce(v.sale_price_ars_cents, v.price_ars_cents)) as price_from,
      max(coalesce(v.sale_price_ars_cents, v.price_ars_cents)) as price_to,
      (array_agg(v.price_ars_cents
         order by coalesce(v.sale_price_ars_cents, v.price_ars_cents), v.price_ars_cents))[1] as list_price,
      bool_or(v.sale_price_ars_cents is not null) as any_sale,
      sum(greatest(v.stock_on_hand - v.stock_reserved, 0))::integer as available,
      count(*)::integer as variants,
      string_agg(concat_ws(' ', v.sku, v.option1_value, v.option2_value, v.option3_value), ' ') as variant_text
    from public.product_variants v
    where v.is_active
    group by v.product_id
  ),
  matches as (
    select
      p.id, p.slug, p.name, p.brand, p.is_featured, p.created_at,
      c.slug as cat_slug, c.name as cat_name,
      vs.price_from, vs.price_to, vs.list_price, vs.any_sale, vs.available, vs.variants
    from public.products p
    join variant_stats vs on vs.product_id = p.id
    left join public.categories c on c.id = p.category_id
    left join public.categories parent on parent.id = c.parent_id
    where p.is_active
      -- Category filter includes direct subcategories.
      and (p_category_slug is null or c.slug = p_category_slug or parent.slug = p_category_slug)
      and (p_min_price_cents is null or vs.price_from >= p_min_price_cents)
      and (p_max_price_cents is null or vs.price_from <= p_max_price_cents)
      and (not coalesce(p_only_available, false) or vs.available > 0)
      and (not coalesce(p_featured_only, false) or p.is_featured)
      and not exists (
        select 1 from words
        where app_private.fold(concat_ws(' ',
                p.name, p.brand, p.description, c.name, parent.name, vs.variant_text))
              not like '%' || words.word || '%'
      )
  )
  select
    m.id, m.slug, m.name, m.brand, m.cat_slug, m.cat_name,
    m.price_from, m.list_price, m.any_sale, m.price_from <> m.price_to,
    m.available, m.variants,
    (select i.storage_path from public.product_images i
      where i.product_id = m.id
      order by i.position, i.created_at
      limit 1),
    m.is_featured, m.created_at,
    count(*) over ()
  from matches m
  order by
    -- Products that can be bought always come first.
    (m.available > 0) desc,
    case when p_sort = 'featured' then m.is_featured end desc nulls last,
    case when p_sort = 'price_asc' then m.price_from end asc nulls last,
    case when p_sort = 'price_desc' then m.price_from end desc nulls last,
    case when p_sort = 'name' then m.name end asc nulls last,
    m.created_at desc,
    m.id
  limit least(greatest(coalesce(p_limit, 24), 1), 60)
  offset greatest(coalesce(p_offset, 0), 0);
$$;
