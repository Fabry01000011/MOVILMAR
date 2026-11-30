-- =============================================================================
-- MOVILMAR · Remove the demo catalog
-- =============================================================================
-- Deletes only rows created by demo_catalog.sql (slug "demo-*", SKU "DEMO-*").
-- Aborts without changes if any demo variant was ever ordered or moved in
-- inventory, because those rows are audit history and must not disappear.
-- Demo categories are removed only when no real product uses them.
-- =============================================================================

begin;

do $$
begin
  if exists (
    select 1 from public.product_variants v
    where v.sku like 'DEMO-%'
      and (exists (select 1 from public.order_items oi where oi.variant_id = v.id)
        or exists (select 1 from public.inventory_movements m where m.variant_id = v.id)
        or exists (select 1 from public.stock_reservations r where r.variant_id = v.id))
  ) then
    raise exception 'Demo variants have orders or inventory history; remove them manually.';
  end if;
end $$;

-- Variants and images cascade from products.
delete from public.products where slug like 'demo-%';

delete from public.categories c
where c.slug in ('fundas', 'cargadores-y-cables', 'protectores', 'accesorios', 'audio', 'smartwatches')
  and not exists (select 1 from public.products p where p.category_id = c.id)
  and not exists (select 1 from public.categories child where child.parent_id = c.id);

-- Second pass for parents whose children were just removed.
delete from public.categories c
where c.slug in ('accesorios', 'audio', 'smartwatches')
  and not exists (select 1 from public.products p where p.category_id = c.id)
  and not exists (select 1 from public.categories child where child.parent_id = c.id);

commit;
