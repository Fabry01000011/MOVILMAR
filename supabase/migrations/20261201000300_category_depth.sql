-- =============================================================================
-- MOVILMAR · Categories are at most two levels deep
-- =============================================================================
-- The store, the chips and catalog_search() understand "category" and
-- "subcategory" only. This trigger keeps the data that way whatever writes
-- it (panel, SQL editor, future CSV import):
--   * a subcategory's parent must be a top-level category;
--   * a category that has subcategories cannot itself become a subcategory.
-- =============================================================================

create or replace function app_private.guard_category_depth()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.parent_id is null then
    return new;
  end if;

  if exists (
    select 1 from public.categories p
    where p.id = new.parent_id and p.parent_id is not null
  ) then
    raise exception 'a subcategory cannot have subcategories'
      using errcode = '23514', hint = 'max_depth';
  end if;

  if tg_op = 'UPDATE' and exists (
    select 1 from public.categories c where c.parent_id = new.id
  ) then
    raise exception 'a category with subcategories cannot become a subcategory'
      using errcode = '23514', hint = 'has_children';
  end if;

  return new;
end;
$$;

create trigger categories_guard_depth
  before insert or update of parent_id on public.categories
  for each row execute function app_private.guard_category_depth();
