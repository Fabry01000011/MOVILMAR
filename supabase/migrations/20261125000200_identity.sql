-- =============================================================================
-- MOVILMAR · Identity: customer profiles and addresses
-- =============================================================================

create table public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  first_name text check (char_length(first_name) <= 80),
  last_name  text check (char_length(last_name) <= 80),
  phone      text check (char_length(phone) <= 30),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function app_private.set_updated_at();

-- Creates the profile when Supabase Auth creates the user (email or Google).
-- Name data from the OAuth provider is a convenience only; the customer can
-- edit it later.
create or replace function app_private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, first_name, last_name)
  values (
    new.id,
    left(nullif(new.raw_user_meta_data ->> 'given_name', ''), 80),
    left(nullif(new.raw_user_meta_data ->> 'family_name', ''), 80)
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function app_private.handle_new_user();

create table public.addresses (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references auth.users (id) on delete cascade,
  label            text check (char_length(label) <= 40),
  recipient_name   text not null check (char_length(recipient_name) between 1 and 120),
  phone            text not null check (char_length(phone) between 6 and 30),
  street           text not null check (char_length(street) between 1 and 120),
  street_number    text not null check (char_length(street_number) between 1 and 20),
  floor_apartment  text check (char_length(floor_apartment) <= 40),
  city             text not null check (char_length(city) between 1 and 80),
  province         text not null check (char_length(province) between 1 and 80),
  postal_code      text not null check (char_length(postal_code) between 4 and 10),
  notes            text check (char_length(notes) <= 300),
  is_default       boolean not null default false,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create index addresses_user_id_idx on public.addresses (user_id);

-- At most one default address per user.
create unique index addresses_one_default_per_user
  on public.addresses (user_id) where is_default;

create trigger addresses_set_updated_at
  before update on public.addresses
  for each row execute function app_private.set_updated_at();
