-- =============================================================================
-- MOVILMAR · Demo catalog (pre-launch testing only)
-- =============================================================================
-- Every demo product has "(demo)" in its name, a slug starting with "demo-"
-- and SKUs starting with "DEMO-". Remove with remove_demo_catalog.sql before
-- loading the real catalog.
--
-- Stock is written directly (flag app.stock_change) WITHOUT inventory
-- movements on purpose: demo rows must be deletable, and movements are
-- append-only. Real stock always goes through admin_record_stock_movement.
-- =============================================================================

begin;

insert into public.categories (slug, name, description, position) values
  ('accesorios', 'Accesorios', 'Fundas, protectores, cargadores y cables.', 10),
  ('audio', 'Audio', 'Auriculares y parlantes.', 20),
  ('smartwatches', 'Smartwatches', 'Relojes inteligentes y bandas.', 30)
on conflict (slug) do nothing;

insert into public.categories (slug, name, parent_id, position)
select v.slug, v.name, c.id, v.position
from (values
  ('fundas', 'Fundas', 11),
  ('cargadores-y-cables', 'Cargadores y cables', 12),
  ('protectores', 'Protectores de pantalla', 13)
) as v(slug, name, position)
cross join public.categories c
where c.slug = 'accesorios'
on conflict (slug) do nothing;

insert into public.products (slug, name, brand, description, category_id, option1_name, is_active, is_featured)
  select v.slug, v.name, v.brand, v.description, c.id, v.option1_name, true, v.featured
  from (values
    ('demo-funda-silicona-iphone-15', 'Funda de silicona para iPhone 15 (demo)', 'Movilmar',
     'Funda de silicona con interior de microfibra. Protege bordes y cámara.' || E'\n' || 'Compatible con carga inalámbrica.',
     'fundas', 'Color', false),
    ('demo-cargador-usb-c-20w', 'Cargador rápido USB-C 20W (demo)', 'Movilmar',
     'Cargador de pared con carga rápida Power Delivery. Ideal para iPhone y Android.',
     'cargadores-y-cables', null, true),
    ('demo-auriculares-bluetooth', 'Auriculares Bluetooth con cancelación de ruido (demo)', 'Sónica',
     'Hasta 30 horas de batería, cancelación activa de ruido y estuche de carga.',
     'audio', 'Color', true),
    ('demo-cable-usb-c-lightning', 'Cable USB-C a Lightning (demo)', 'Movilmar',
     'Cable reforzado con malla de nylon.',
     'cargadores-y-cables', 'Largo', false),
    ('demo-smartwatch-deportivo', 'Smartwatch deportivo (demo)', 'Pulso',
     'Monitor de ritmo cardíaco, GPS y resistencia al agua.',
     'smartwatches', 'Color', true),
    ('demo-vidrio-templado', 'Protector de pantalla de vidrio templado (demo)', 'Movilmar',
     'Dureza 9H, bordes redondeados y kit de colocación.',
     'protectores', 'Modelo', false),
    ('demo-parlante-portatil', 'Parlante portátil resistente al agua (demo)', 'Sónica',
     'Sonido 360°, 12 horas de batería.',
     'audio', null, false)
  ) as v(slug, name, brand, description, category_slug, option1_name, featured)
  join public.categories c on c.slug = v.category_slug
  on conflict (slug) do nothing;

select set_config('app.stock_change', 'on', true);

insert into public.product_variants (product_id, sku, option1_value, price_ars_cents, sale_price_ars_cents, stock_on_hand, position)
select p.id, v.sku, v.option1, v.price * 100, v.sale * 100, v.stock, v.position
from (values
  ('demo-funda-silicona-iphone-15', 'DEMO-FUN15-NEG', 'Negro', 15000, null::bigint, 5, 0),
  ('demo-funda-silicona-iphone-15', 'DEMO-FUN15-AZU', 'Azul', 15000, null, 0, 1),
  ('demo-funda-silicona-iphone-15', 'DEMO-FUN15-ROJ', 'Rojo', 15000, 12000, 2, 2),
  ('demo-cargador-usb-c-20w', 'DEMO-CARG20W', null, 25000, 21000, 8, 0),
  ('demo-auriculares-bluetooth', 'DEMO-AUR-NEG', 'Negro', 45000, null, 3, 0),
  ('demo-auriculares-bluetooth', 'DEMO-AUR-BLA', 'Blanco', 45000, null, 0, 1),
  ('demo-cable-usb-c-lightning', 'DEMO-CAB-1M', '1 m', 9500, null, 10, 0),
  ('demo-cable-usb-c-lightning', 'DEMO-CAB-2M', '2 m', 12500, null, 4, 1),
  ('demo-smartwatch-deportivo', 'DEMO-SW-NEG', 'Negro', 89000, null, 2, 0),
  ('demo-smartwatch-deportivo', 'DEMO-SW-ROS', 'Rosa', 89000, 79000, 1, 1),
  ('demo-vidrio-templado', 'DEMO-VID-13', 'iPhone 13', 6000, null, 10, 0),
  ('demo-vidrio-templado', 'DEMO-VID-14', 'iPhone 14', 6000, null, 0, 1),
  ('demo-vidrio-templado', 'DEMO-VID-15', 'iPhone 15', 6000, null, 6, 2),
  ('demo-parlante-portatil', 'DEMO-PARL', null, 55000, null, 0, 0)
) as v(slug, sku, option1, price, sale, stock, position)
join public.products p on p.slug = v.slug
on conflict (sku) do nothing;

select set_config('app.stock_change', 'off', true);

commit;
