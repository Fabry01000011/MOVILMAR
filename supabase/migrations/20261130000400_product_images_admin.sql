-- =============================================================================
-- MOVILMAR · Product photo management
-- =============================================================================
-- Photos are uploaded by the admin's browser straight to Storage (they are
-- too large for a Server Action / Vercel request body), then registered in
-- product_images by a server action.
-- =============================================================================

-- Storage `remove()` and `exists()` read object metadata, which needs SELECT
-- on storage.objects. Admin only: the bucket is public for downloads by URL,
-- but nobody else can list its contents.
create policy "product-images: admin select" on storage.objects
  for select to authenticated
  using (bucket_id = 'product-images' and (select public.is_admin()));

-- Every photo lives under its own product's folder:
--   products/<product_id>/<uuid>.<webp|jpg|png|avif>
-- so a row can never point at another product's file (or outside the bucket
-- layout), whatever the client sends.
alter table public.product_images
  add constraint product_images_path_in_product_folder check (
    storage_path ~ ('^products/' || product_id::text
      || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(webp|jpg|png|avif)$')
  );
