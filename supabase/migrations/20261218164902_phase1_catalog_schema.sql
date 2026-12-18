-- Phase 1 — catalog database schema and security.
--
-- Scope:
--   - public.categories
--   - public.products (includes product-level inventory via stock)
--   - public.product_images
--   - storage.buckets / storage.objects policy for public product images
--
-- This migration does NOT:
--   - insert demo products or categories
--   - connect the storefront to Supabase
--   - change Supabase Auth, /api/admin-verify, or public.admin_allowlist
--   - add service-role keys or privileged VITE_ variables
--
-- Authorization reuses the existing public.admin_allowlist table created by
-- supabase/admin_auth.sql. Only the active allowlist row for
-- jiastore65@gmail.com is treated as admin.

-- ---------------------------------------------------------------------------
-- 0. Admin check helper
-- ---------------------------------------------------------------------------
-- SECURITY DEFINER is used deliberately here. It is the safest way for RLS
-- policies on public tables and storage.objects to ask "is this JWT the
-- configured admin?" without granting anon SELECT privileges on
-- public.admin_allowlist or duplicating the admin-email rule in many policies.
-- The function takes no user input, is STABLE, pins search_path, returns only a
-- boolean, and is executable by anon/authenticated only.
create or replace function public.jia_is_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(
    auth.uid() is not null
    and exists (
      select 1
      from public.admin_allowlist a
      where a.user_id = auth.uid()
        and lower(a.email) = 'jiastore65@gmail.com'
        and a.active = true
    ),
    false
  );
$$;

revoke all on function public.jia_is_admin() from public;
grant execute on function public.jia_is_admin() to anon, authenticated;

comment on function public.jia_is_admin() is
  'Returns true only for the active Supabase auth user mapped to the single admin allowlist row.';

-- Shared updated_at trigger function. SECURITY INVOKER (default) is sufficient.
create or replace function public.jia_set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 1. Categories
-- ---------------------------------------------------------------------------
create table if not exists public.categories (
  id          uuid primary key default gen_random_uuid(),
  legacy_id   text unique,
  slug        text not null unique,
  name_en     text not null,
  name_ar     text not null,
  image       text not null default '',
  active      boolean not null default true,
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint categories_slug_format check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  constraint categories_sort_order_nonnegative check (sort_order >= 0)
);

comment on table public.categories is
  'Public product categories. Public reads are limited to active rows; all writes require the admin allowlist.';

drop trigger if exists jia_categories_set_updated_at on public.categories;
create trigger jia_categories_set_updated_at
  before update on public.categories
  for each row execute function public.jia_set_updated_at();

-- ---------------------------------------------------------------------------
-- 2. Products (inventory is product-level stock)
-- ---------------------------------------------------------------------------
-- Inventory review from the existing app:
--   src/lib/types.ts -> Product.stock: number
--   src/store/ShopContext.tsx -> cart quantity is capped by product.stock
--   src/lib/types.ts -> ProductColor[] is descriptive only; no size model exists
-- Therefore Phase 1 uses one reliable product-level stock integer. `colors`
-- and `sizes` remain descriptive product metadata, not per-variant inventory.
create table if not exists public.products (
  id            uuid primary key default gen_random_uuid(),
  legacy_id     text unique,
  slug          text not null unique,
  name_en       text not null,
  name_ar       text not null,
  desc_en       text not null default '',
  desc_ar       text not null default '',
  price         numeric(10,2) not null check (price > 0),
  sale_price    numeric(10,2),
  stock         integer not null default 0 check (stock >= 0),
  category_id   uuid not null references public.categories(id) on delete restrict,
  colors        jsonb not null default '[]'::jsonb,
  sizes         text[] not null default '{}',
  rating        numeric(2,1) not null default 0 check (rating >= 0 and rating <= 5),
  reviews_count integer not null default 0 check (reviews_count >= 0),
  featured      boolean not null default false,
  bestseller    boolean not null default false,
  tags          text[] not null default '{}',
  fabric_en     text,
  fabric_ar     text,
  ingredients   text,
  active        boolean not null default false,
  sort_order    integer not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint products_slug_format check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  constraint products_sale_price_valid check (
    sale_price is null or (sale_price > 0 and sale_price < price)
  ),
  constraint products_colors_array check (jsonb_typeof(colors) = 'array'),
  constraint products_tags_valid check (tags <@ array['new', 'bestseller']::text[]),
  constraint products_sizes_clean check (array_position(sizes, '') is null),
  constraint products_sort_order_nonnegative check (sort_order >= 0)
);

comment on table public.products is
  'Catalog products. active=true means published; stock is the single inventory quantity.';

comment on column public.products.price is
  'Original/compare-at price. Maps to Product.price in src/lib/types.ts.';

comment on column public.products.sale_price is
  'Current sale price when lower than price. Maps to Product.salePrice.';

drop trigger if exists jia_products_set_updated_at on public.products;
create trigger jia_products_set_updated_at
  before update on public.products
  for each row execute function public.jia_set_updated_at();

create index if not exists jia_products_active_created_idx
  on public.products (active, created_at desc);

create index if not exists jia_products_category_active_idx
  on public.products (category_id, active);

create index if not exists jia_products_featured_idx
  on public.products (featured) where active = true;

create index if not exists jia_products_bestseller_idx
  on public.products (bestseller) where active = true;

create index if not exists jia_products_tags_idx
  on public.products using gin (tags);

-- ---------------------------------------------------------------------------
-- 3. Product images
-- ---------------------------------------------------------------------------
create table if not exists public.product_images (
  id           uuid primary key default gen_random_uuid(),
  product_id   uuid not null references public.products(id) on delete cascade,
  url          text not null,
  storage_path text,
  alt_en       text,
  alt_ar       text,
  position     integer not null check (position >= 0),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint product_images_url_not_blank check (length(btrim(url)) > 0),
  constraint product_images_product_position_key unique (product_id, position)
);

comment on table public.product_images is
  'Ordered image URLs for a product. Multiple rows map to Product.images: string[] in gallery order.';

comment on column public.product_images.storage_path is
  'Storage object path when the image is stored in the product-images bucket; nullable for legacy URLs.';

drop trigger if exists jia_product_images_set_updated_at on public.product_images;
create trigger jia_product_images_set_updated_at
  before update on public.product_images
  for each row execute function public.jia_set_updated_at();

-- ---------------------------------------------------------------------------
-- 4. RLS and grants (public schema)
-- ---------------------------------------------------------------------------
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.product_images enable row level security;

revoke all on table public.categories, public.products, public.product_images from anon, authenticated;

grant select on public.categories, public.products, public.product_images to anon, authenticated;
grant insert, update, delete on public.categories, public.products, public.product_images to authenticated;

-- Categories: anon/authenticated visitors may read active categories.
-- All category writes require the allowlist-backed admin check, not just
-- membership in the authenticated role.
drop policy if exists "jia_categories_public_read_active" on public.categories;
create policy "jia_categories_public_read_active"
  on public.categories
  for select
  to anon, authenticated
  using (active = true);

drop policy if exists "jia_categories_admin_all" on public.categories;
create policy "jia_categories_admin_all"
  on public.categories
  for all
  to authenticated
  using (public.jia_is_admin())
  with check (public.jia_is_admin());

-- Products: anon/authenticated visitors may read published products only.
-- Draft products are visible only to the allowlist-backed admin.
drop policy if exists "jia_products_public_read_published" on public.products;
create policy "jia_products_public_read_published"
  on public.products
  for select
  to anon, authenticated
  using (active = true);

drop policy if exists "jia_products_admin_all" on public.products;
create policy "jia_products_admin_all"
  on public.products
  for all
  to authenticated
  using (public.jia_is_admin())
  with check (public.jia_is_admin());

-- Product images: public metadata is readable only when its product is
-- published. Admin may read/manage images for draft or published products.
drop policy if exists "jia_product_images_public_read_published" on public.product_images;
create policy "jia_product_images_public_read_published"
  on public.product_images
  for select
  to anon, authenticated
  using (
    exists (
      select 1
      from public.products p
      where p.id = product_id
        and p.active = true
    )
  );

drop policy if exists "jia_product_images_admin_all" on public.product_images;
create policy "jia_product_images_admin_all"
  on public.product_images
  for all
  to authenticated
  using (public.jia_is_admin())
  with check (public.jia_is_admin());

-- ---------------------------------------------------------------------------
-- 5. Storage bucket and policies
-- ---------------------------------------------------------------------------
-- Public bucket: storefront <img src> URLs work without signed URLs.
-- Writes are controlled below by storage.objects RLS policies.
insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do update
  set public = true;

update storage.buckets
  set file_size_limit = 5242880,
      allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/avif']
  where id = 'product-images';

alter table storage.objects enable row level security;

-- Public read is required for normal storefront image display.
drop policy if exists "jia_product_images_public_read" on storage.objects;
create policy "jia_product_images_public_read"
  on storage.objects
  for select
  using (bucket_id = 'product-images');

-- Upsert uploads need both INSERT and UPDATE policies. SELECT is covered by
-- the public read policy above. DELETE is separate for admin cleanup.
drop policy if exists "jia_product_images_admin_insert" on storage.objects;
create policy "jia_product_images_admin_insert"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'product-images'
    and public.jia_is_admin()
  );

drop policy if exists "jia_product_images_admin_update" on storage.objects;
create policy "jia_product_images_admin_update"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'product-images'
    and public.jia_is_admin()
  )
  with check (
    bucket_id = 'product-images'
    and public.jia_is_admin()
  );

drop policy if exists "jia_product_images_admin_delete" on storage.objects;
create policy "jia_product_images_admin_delete"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'product-images'
    and public.jia_is_admin()
  );

-- No anon write policies are created. Authenticated non-admin users fail the
-- public.jia_is_admin() check. No service role key is used or required.
