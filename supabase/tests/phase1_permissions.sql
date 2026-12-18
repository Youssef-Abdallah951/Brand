-- Phase 1 permission tests for the catalog schema.
--
-- IMPORTANT:
--   - Run this only in a LOCAL or disposable Supabase database after applying
--     migrations and after creating the authorized admin allowlist row.
--   - Never run against Production.
--   - All fixtures are created inside one transaction and rolled back.
--   - No fake catalog data is persisted.
--
-- Storage test scope:
--   - Direct SQL INSERT/UPDATE/DELETE against storage.objects is NOT used here.
--     Supabase blocks direct deletion from storage tables in this environment
--     ("Direct deletion from storage tables is not allowed. Use the Storage API
--     instead."), and direct SQL DML is not an actual Storage API authorization
--     test.
--   - This script verifies public-table RLS only. Storage bucket/policy
--     definitions are validated statically in scripts/verify-phase1-migration.mjs.
--   - Storage upload/update/delete authorization MUST be tested through the
--     actual Supabase Storage HTTP API using separate credentials:
--       1) anonymous (no session)
--       2) authenticated non-admin (valid JWT, not in admin_allowlist)
--       3) authorized admin (active jiastore65@gmail.com allowlist row)
--   - Manual Storage API verification is documented separately in
--     docs/phase1-database-security.md (section 6.3).
--
-- Replace nothing below. The admin UUID is read from public.admin_allowlist.
-- The non-admin JWT subject is a random UUID with no allowlist row.

begin;

create temp table phase1_ids (
  category_id uuid,
  published_id uuid,
  draft_id uuid,
  image_id uuid
) on commit drop;

-- Owner-role fixtures (rolled back at the end).
with c as (
  insert into public.categories (slug, name_en, name_ar, active)
  values (
    'phase1-test-' || replace(gen_random_uuid()::text, '-', ''),
    'Phase 1 Test',
    'اختبار المرحلة الأولى',
    true
  )
  returning id
), p_pub as (
  insert into public.products (slug, name_en, name_ar, price, category_id, active)
  select
    'phase1-pub-' || replace(gen_random_uuid()::text, '-', ''),
    'Published Fixture',
    'منتج منشور',
    100,
    c.id,
    true
  from c
  returning id
), p_draft as (
  insert into public.products (slug, name_en, name_ar, price, category_id, active)
  select
    'phase1-draft-' || replace(gen_random_uuid()::text, '-', ''),
    'Draft Fixture',
    'منتج مسودة',
    100,
    c.id,
    false
  from c
  returning id
), img as (
  insert into public.product_images (product_id, url, position)
  select p_pub.id, 'https://example.invalid/phase1-test.jpg', 0
  from p_pub
  returning id
)
insert into phase1_ids (category_id, published_id, draft_id, image_id)
select c.id, p_pub.id, p_draft.id, img.id
from c cross join p_pub cross join p_draft cross join img;


grant select on phase1_ids to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 1. Public visitor (anon)
-- ---------------------------------------------------------------------------
-- Temporary test-only grant. The migration gives anon SELECT only, so a direct
-- anon UPDATE/DELETE would fail on missing table privilege before RLS is tested.
-- Granting here lets the ROW_COUNT assertions below verify RLS itself. The grant
-- is revoked immediately after the anon block and is always rolled back.
grant update, delete on public.products to anon;

set local role anon;
select set_config('request.jwt.claim.sub', '', true);

do $$
declare
  n int;
  succeeded boolean;
  affected_rows int;
begin
  -- Public can read published products and their public image metadata.
  select count(*) into n
  from public.products
  where id = (select published_id from phase1_ids);
  if n <> 1 then raise exception 'FAIL: anon cannot read published product'; end if;

  select count(*) into n
  from public.product_images
  where id = (select image_id from phase1_ids);
  if n <> 1 then raise exception 'FAIL: anon cannot read published product image metadata'; end if;

  -- Public cannot read draft products.
  select count(*) into n
  from public.products
  where id = (select draft_id from phase1_ids);
  if n <> 0 then raise exception 'FAIL: anon can read draft product'; end if;

  -- Public cannot create products.
  succeeded := false;
  begin
    insert into public.products (slug, name_en, name_ar, price, category_id, active)
    select 'phase1-anon-' || replace(gen_random_uuid()::text, '-', ''), 'X', 'س', 100, category_id, false
    from phase1_ids;
    succeeded := true;
  exception when others then null;
  end;
  if succeeded then raise exception 'FAIL: anon created a product'; end if;

  -- Public cannot update products.
  -- RLS rejection affects zero rows without raising an exception.
  update public.products set name_en = 'anon hacked'
  where id = (select published_id from phase1_ids);
  get diagnostics affected_rows = row_count;
  if affected_rows <> 0 then
    raise exception 'FAIL: anon updated % product row(s)', affected_rows;
  end if;

  -- Public cannot delete products.
  delete from public.products where id = (select published_id from phase1_ids);
  get diagnostics affected_rows = row_count;
  if affected_rows <> 0 then
    raise exception 'FAIL: anon deleted % product row(s)', affected_rows;
  end if;

  -- Storage upload/update/delete authorization is intentionally NOT tested here
  -- via direct SQL DML against storage.objects. Supabase blocks direct deletion
  -- from storage tables, and SQL DML is not the Storage HTTP API path.
  -- Verify Storage API authorization separately with anon, non-admin, and admin
  -- credentials (see docs/phase1-database-security.md section 6.3).

  raise notice 'PASS: anon read/write permission checks';
end $$;

reset role;

-- Remove the test-only anon privilege immediately. The surrounding rollback is
-- a second safety net.
revoke update, delete on public.products from anon;

-- ---------------------------------------------------------------------------
-- 2. Authenticated account NOT in admin_allowlist
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claim.sub', gen_random_uuid()::text, true);

do $$
declare
  n int;
  succeeded boolean;
  affected_rows int;
begin
  if public.jia_is_admin() then raise exception 'FAIL: non-admin JWT passed admin check'; end if;

  -- Non-admin visitors still have normal public catalog reads.
  select count(*) into n
  from public.products
  where id = (select published_id from phase1_ids);
  if n <> 1 then raise exception 'FAIL: non-admin cannot read published product'; end if;

  select count(*) into n
  from public.products
  where id = (select draft_id from phase1_ids);
  if n <> 0 then raise exception 'FAIL: non-admin can read draft product'; end if;

  -- Non-admin cannot create products (INSERT denial) or update/delete products
  -- (ROW_COUNT assertions below).
  succeeded := false;
  begin
    insert into public.products (slug, name_en, name_ar, price, category_id, active)
    select 'phase1-nonadmin-' || replace(gen_random_uuid()::text, '-', ''), 'X', 'س', 100, category_id, false
    from phase1_ids;
    succeeded := true;
  exception when others then null;
  end;
  if succeeded then raise exception 'FAIL: non-admin created a product'; end if;

  -- RLS rejection affects zero rows without raising an exception.
  update public.products set name_en = 'non-admin hacked'
  where id = (select published_id from phase1_ids);
  get diagnostics affected_rows = row_count;
  if affected_rows <> 0 then
    raise exception 'FAIL: non-admin updated % product row(s)', affected_rows;
  end if;

  delete from public.products where id = (select published_id from phase1_ids);
  get diagnostics affected_rows = row_count;
  if affected_rows <> 0 then
    raise exception 'FAIL: non-admin deleted % product row(s)', affected_rows;
  end if;

  -- Non-admin cannot manage categories.
  succeeded := false;
  begin
    insert into public.categories (slug, name_en, name_ar, active)
    values ('phase1-nonadmin-cat-' || replace(gen_random_uuid()::text, '-', ''), 'X', 'س', true);
    succeeded := true;
  exception when others then null;
  end;
  if succeeded then raise exception 'FAIL: non-admin created a category'; end if;

  -- Storage upload/update/delete authorization is intentionally NOT tested here
  -- via direct SQL DML against storage.objects. Supabase blocks direct deletion
  -- from storage tables, and SQL DML is not the Storage HTTP API path.
  -- Verify Storage API authorization separately with anon, non-admin, and admin
  -- credentials (see docs/phase1-database-security.md section 6.3).

  raise notice 'PASS: non-admin authenticated permission checks';
end $$;

reset role;

-- ---------------------------------------------------------------------------
-- 3. Authorized admin from public.admin_allowlist
-- ---------------------------------------------------------------------------
do $$
declare
  admin_id uuid;
begin
  select user_id into admin_id
  from public.admin_allowlist
  where active = true
    and lower(email) = 'jiastore65@gmail.com'
  limit 1;

  if admin_id is null then
    raise exception 'SKIP/FAIL: no active admin allowlist row found; cannot run admin tests';
  end if;

  perform set_config('jia.test_admin_id', admin_id::text, true);
end $$;

set local role authenticated;
select set_config('request.jwt.claim.sub', current_setting('jia.test_admin_id'), true);

do $$
declare
  n int;
  new_category_id uuid;
  new_product_id uuid;
  new_image_id uuid;
begin
  if not public.jia_is_admin() then raise exception 'FAIL: admin JWT did not pass admin check'; end if;

  -- Admin can read drafts.
  select count(*) into n
  from public.products
  where id = (select draft_id from phase1_ids);
  if n <> 1 then raise exception 'FAIL: admin cannot read draft product'; end if;

  -- Admin can update an existing record (RLS must not block this).
  update public.products
  set name_en = name_en || ' updated'
  where id = (select draft_id from phase1_ids);
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL: admin update of existing product did not affect one row'; end if;

  -- Admin can create categories, products, and image metadata.
  insert into public.categories (slug, name_en, name_ar, active)
  values ('phase1-admin-' || replace(gen_random_uuid()::text, '-', ''), 'Admin created', 'بواسطة المسؤول', true)
  returning id into new_category_id;
  if new_category_id is null then raise exception 'FAIL: admin category insert returned no id'; end if;

  insert into public.products (slug, name_en, name_ar, price, category_id, active)
  values (
    'phase1-admin-p-' || replace(gen_random_uuid()::text, '-', ''),
    'Admin product',
    'منتج المسؤول',
    100,
    new_category_id,
    true
  )
  returning id into new_product_id;
  if new_product_id is null then raise exception 'FAIL: admin product insert returned no id'; end if;

  insert into public.product_images (product_id, url, position)
  values (new_product_id, 'https://example.invalid/admin-upload.jpg', 0)
  returning id into new_image_id;
  if new_image_id is null then raise exception 'FAIL: admin image metadata insert returned no id'; end if;

  -- Storage upload/update/delete authorization is intentionally NOT tested here
  -- via direct SQL DML against storage.objects. Supabase blocks direct deletion
  -- from storage tables, and SQL DML is not the Storage HTTP API path.
  -- Verify Storage API authorization separately with anon, non-admin, and admin
  -- credentials (see docs/phase1-database-security.md section 6.3).

  -- Admin can delete image metadata.
  delete from public.product_images where id = (select image_id from phase1_ids);
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL: admin image metadata delete did not affect one row'; end if;

  raise notice 'PASS: authorized admin permission checks';
end $$;

reset role;

rollback;

-- After rollback:
--   - no fixture categories/products/image rows remain
--   - the temporary test-only anon UPDATE/DELETE grant is gone
--   - no production data was touched
--
-- Storage API tests remain unexecuted in this script by design.
