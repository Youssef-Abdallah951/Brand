# Phase 1 — Database Schema & Security Report

Phase 1 is complete **locally only**. No Production database changes were applied.

## 1. Files created or modified

Created by CLI:

- `supabase/migrations/20261218164902_phase1_catalog_schema.sql`

Created for verification:

- `supabase/tests/phase1_permissions.sql`
- `scripts/verify-phase1-migration.mjs`
- `docs/phase1-database-security.md`

Not modified:

- `src/pages/AdminLogin.tsx`
- `src/pages/AdminDashboard.tsx`
- `src/lib/adminAuth.ts`
- `api/admin-verify.js`
- `src/lib/data.ts`
- `src/lib/types.ts`
- `src/store/ShopContext.tsx`
- any storefront page or public asset
- `supabase/admin_auth.sql`

No demo products, categories, or images were inserted.

---

## 2. Inspection results

### 2.1 Requested path correction

`src/contexts/ShopContext.tsx` does not exist. The active context file is:

- `src/store/ShopContext.tsx`

It initializes `products`, `categories`, and `zones` from `src/lib/data.ts` and exposes loading/error/reload fields that are currently no-ops — `src/store/ShopContext.tsx:48-62`.

### 2.2 Existing data model — verified

`src/lib/data.ts`:

- `SEED_CATEGORIES` uses `id`, `slug`, `nameEn`, `nameAr`, `image`, `active` — lines 11-17.
- `SEED_PRODUCTS` is currently empty — line 21.
- `SEED_ZONES` exists but is out of scope for Phase 1 — lines 23-28.

`src/lib/types.ts`:

- `Category` — lines 3-10
- `ProductColor` — lines 12-16
- `ProductTag = "new" | "bestseller"` — line 18
- `Product` — lines 20-43

Important preserved fields:

- `price` is the original/compare-at price.
- `salePrice` is the discounted price when lower than `price`.
- `stock` is a single product-level inventory number.
- `colors?: ProductColor[]` is descriptive metadata.
- No size model exists in the current TypeScript types.
- `featured`, `bestseller`, `tags`, `rating`, `reviewsCount`, `fabricAr`, `fabricEn`, `ingredients`, `active`, and `createdAt` are preserved.
- `Category.image` is preserved as a text column.

### 2.3 Existing Supabase configuration — verified

- `src/lib/adminAuth.ts` creates the only browser Supabase client using `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
- `api/admin-verify.js` verifies the JWT server-side with `auth.getUser(token)` and checks `public.admin_allowlist` under the user's JWT.
- `supabase/admin_auth.sql` creates `public.admin_allowlist`, enables RLS, grants only `SELECT` to `authenticated`, and creates the `admin_self_read` policy. It intentionally has no write policies.
- `.env.example` lists only anon/publishable values; no service role key.
- `vercel.json` excludes `/api/` from SPA rewrites and allows Supabase in CSP.
- No Storage bucket definitions or Storage policies existed in the repository before Phase 1.

### 2.4 Migration tooling

- Global `supabase` CLI: not installed.
- `npx --yes supabase --version`: **3.7.0**
- Migration generated with:

```powershell
npx --yes supabase migration new phase1_catalog_schema
```

Generated file:

```text
supabase/migrations/20261218164902_phase1_catalog_schema.sql
```

No migration filename was invented or overwritten.

### 2.5 Local test environment

- `docker --version`: not available.
- Therefore no local Supabase database could be started.
- No live permission tests were run against Production.
- Static migration verification and a repeatable local/dev permission test script were created instead.

---

## 3. Final database schema

### `public.categories`

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` | PK, default `gen_random_uuid()` |
| `legacy_id` | `text` | Unique nullable legacy ID for compatibility |
| `slug` | `text` | Unique, URL-safe lowercase check |
| `name_en` | `text` | Required |
| `name_ar` | `text` | Required |
| `image` | `text` | Defaults to empty string; maps to `Category.image` |
| `active` | `boolean` | Defaults `true`; public reads only active rows |
| `sort_order` | `integer` | Non-negative |
| `created_at` | `timestamptz` | Default `now()` |
| `updated_at` | `timestamptz` | Trigger-maintained |

### `public.products`

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` | PK, default `gen_random_uuid()` |
| `legacy_id` | `text` | Unique nullable legacy ID |
| `slug` | `text` | Unique, URL-safe lowercase check |
| `name_en` | `text` | Required |
| `name_ar` | `text` | Required |
| `desc_en` | `text` | Defaults to empty string |
| `desc_ar` | `text` | Defaults to empty string |
| `price` | `numeric(10,2)` | Must be `> 0`; original/compare-at price |
| `sale_price` | `numeric(10,2)` | Nullable; when present must be `> 0` and `< price` |
| `stock` | `integer` | Non-negative; single product-level inventory |
| `category_id` | `uuid` | FK to `categories(id)`, `on delete restrict` |
| `colors` | `jsonb` | Array; matches `ProductColor[]` shape |
| `sizes` | `text[]` | Descriptive metadata only; no per-size inventory |
| `rating` | `numeric(2,1)` | 0–5 |
| `reviews_count` | `integer` | Non-negative |
| `featured` | `boolean` | Defaults `false` |
| `bestseller` | `boolean` | Defaults `false` |
| `tags` | `text[]` | Restricted to `new` / `bestseller` |
| `fabric_en` | `text` | Nullable |
| `fabric_ar` | `text` | Nullable |
| `ingredients` | `text` | Nullable |
| `active` | `boolean` | Defaults `false`; `true` means published |
| `sort_order` | `integer` | Non-negative |
| `created_at` | `timestamptz` | Default `now()` |
| `updated_at` | `timestamptz` | Trigger-maintained |

Indexes:

- `(active, created_at desc)`
- `(category_id, active)`
- partial `featured` where active
- partial `bestseller` where active
- GIN on `tags`

### `public.product_images`

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` | PK |
| `product_id` | `uuid` | FK to `products(id)`, cascade delete |
| `url` | `text` | Public HTTPS URL or legacy local path |
| `storage_path` | `text` | Nullable bucket object path |
| `alt_en` | `text` | Nullable |
| `alt_ar` | `text` | Nullable |
| `position` | `integer` | Non-negative; unique per product |
| `created_at` | `timestamptz` | Default `now()` |
| `updated_at` | `timestamptz` | Trigger-maintained |

Multiple rows per product preserve `Product.images: string[]` ordering.

### Inventory decision

Current inventory is represented only as `Product.stock: number` and cart quantities are capped by that value — `src/lib/types.ts:29`, `src/store/ShopContext.tsx:87-125`. Colors are descriptive variants; sizes do not exist in the current model.

Phase 1 therefore uses one reliable product-level `stock` integer. No separate variant-inventory table was added.

---

## 4. RLS design and policy explanations

All new public tables have RLS enabled:

- `public.categories`
- `public.products`
- `public.product_images`

`public.admin_allowlist` was left unchanged and already has RLS enabled.

### Admin helper: `public.jia_is_admin()`

```sql
auth.uid() is not null
and exists (
  select 1
  from public.admin_allowlist a
  where a.user_id = auth.uid()
    and lower(a.email) = 'jiastore65@gmail.com'
    and a.active = true
)
```

It is `SECURITY DEFINER` deliberately:

- **Why necessary:** RLS policies on products, categories, and `storage.objects` need to ask whether the JWT belongs to the configured admin without granting anon `SELECT` on `admin_allowlist`.
- **Hardening:** no arguments, `STABLE`, pinned `search_path = public, pg_temp`, returns only boolean, execute granted only to `anon` and `authenticated`.

Authorization uses `auth.uid()` plus the active allowlist row. It does **not** use `user_metadata`, client email, or `TO authenticated` alone.

### Table policies

| Policy | Table | Effect |
|---|---|---|
| `jia_categories_public_read_active` | categories | Public and authenticated visitors can read `active = true` categories. |
| `jia_categories_admin_all` | categories | Only allowlist-backed admin can insert/update/delete categories and read inactive categories. |
| `jia_products_public_read_published` | products | Public and authenticated visitors can read `active = true` products. |
| `jia_products_admin_all` | products | Only allowlist-backed admin can insert/update/delete products and read drafts. |
| `jia_product_images_public_read_published` | product_images | Image metadata is readable only when its product is published. |
| `jia_product_images_admin_all` | product_images | Only admin can read/manage image metadata for any product. |

Grants:

- `SELECT` on all three tables to `anon` and `authenticated`.
- `INSERT`, `UPDATE`, `DELETE` on all three tables only to `authenticated`.
- No write grants to `anon`.
- Non-admin `authenticated` users have table privileges but RLS denies writes.

---

## 5. Storage configuration

Bucket:

- ID/name: `product-images`
- Public: `true`
- File size limit: 5 MB
- Allowed MIME types: JPEG, PNG, WebP, AVIF

Storage policies:

| Policy | Command | Effect |
|---|---|---|
| `jia_product_images_public_read` | SELECT | Anyone can read objects in `product-images`, enabling normal storefront `<img src>` URLs. |
| `jia_product_images_admin_insert` | INSERT | Only allowlist-backed admin can upload. |
| `jia_product_images_admin_update` | UPDATE | Only allowlist-backed admin can replace/upsert an existing object. |
| `jia_product_images_admin_delete` | DELETE | Only allowlist-backed admin can delete objects. |

Upsert note: `SELECT`, `INSERT`, and `UPDATE` are all accounted for. Public `SELECT` allows reading the existing object; admin policies allow insert and update during upsert.

No Storage write policy exists for `anon`. Authenticated non-admins fail `public.jia_is_admin()`.

---

## 6. Actual test results

### 6.1 Static verification — run and passed

Command:

```powershell
node scripts/verify-phase1-migration.mjs
```

Result:

```text
43/43 static checks passed.
```

Verified statically:

- required tables and columns exist
- RLS is enabled
- public read policies restrict to active/published rows
- admin policies call the allowlist-backed helper
- no anon write grant
- Storage public read + admin insert/update/delete policies exist
- admin helper uses `auth.uid()` and active allowlist row
- no service role key variable
- no privileged `VITE_` variable
- `admin_allowlist` is not recreated or weakened
- no demo catalog rows are inserted
- unauthorized UPDATE/DELETE use `ROW_COUNT` assertions, not success booleans
- INSERT denial checks remain exception-based
- Storage DML tests are documented as RLS-only checks

### 6.2 Permission tests — prepared, not executed locally

File:

```text
supabase/tests/phase1_permissions.sql
```

This script uses a rolled-back transaction and covers:

1. Public can read published products.
2. Public cannot read draft products.
3. Public cannot create/update/delete products.
4. Authenticated non-admin can read published only.
5. Authenticated non-admin cannot create products/categories or insert `storage.objects` rows; unauthorized UPDATE/DELETE are asserted with `ROW_COUNT = 0`.
6. Authorized admin can read drafts, update existing records, create products/categories/images, and insert/update/delete `storage.objects` rows under database RLS.
7. Public can read the public bucket object row; public cannot insert `storage.objects` rows.

Direct DML against `storage.objects` verifies database RLS policies only. It does **not** verify Supabase Storage API uploads, downloads, or public URL delivery. The manual Storage API verification remains documented separately in section 6.3.

It was **not executed** because Docker is unavailable in this environment and no local Supabase database was started. It was also not run against Production.

### 6.3 Storage API authorization tests — manual procedure remains (unexecuted)

After applying the migration to a local/dev Supabase project, test through the **actual Supabase Storage HTTP API** (not direct SQL DML on `storage.objects`):

1. As the authorized admin (`jiastore65@gmail.com`, active allowlist row), upload a small image to bucket `product-images`, for example `products/test/public-url-check.jpg`.
2. Copy the public URL from Supabase Storage.
3. Open it in a private/incognito browser window with no Supabase session. Expected: image loads with HTTP `200`.
4. As anonymous (no session), attempt upload/update/delete via the Storage API. Expected: denied.
5. As an authenticated non-admin (valid JWT, not in `admin_allowlist`), attempt upload/update/delete via the Storage API. Expected: denied.
6. As the authorized admin, attempt update/replace and delete via the Storage API. Expected: allowed.

These API tests were **not executed** in this environment.

---

## 7. Remaining security risks

1. **Security definer helper**
   - Necessary as explained above.
   - Hardened with fixed `search_path`, no arguments, boolean-only return, and restricted execute grants.
   - Should be reviewed during owner approval.

2. **Public Storage bucket**
   - Any object URL in `product-images` is publicly readable by design.
   - This is required for storefront images.
   - Draft-product images uploaded to this bucket would also have public URLs if guessed. Recommended operational rule: upload draft images only when ready to publish, or add a private draft bucket in a later phase if required.

3. **Live RLS tests not yet executed**
   - Static checks passed, but policy behavior must be verified in a local/dev Supabase project using `supabase/tests/phase1_permissions.sql`.

4. **Existing `/api/admin-verify.js` email matching**
   - Not modified in Phase 1.
   - Existing logic lowercases the JWT email but queries `admin_allowlist.email` with an exact `.eq()`. Current lowercase allowlist row works.
   - Left unchanged due strict scope.

5. **No variant-level inventory**
   - Color and size metadata are descriptive only.
   - Stock remains product-level, matching the current app.

6. **Storage MIME/size enforcement**
   - Bucket configuration limits type and size.
   - Admin UI validation should still enforce client-side checks in a later phase.

---

## 8. Instructions for applying the migration

Do **not** apply to Production until you approve after reviewing this report.

Recommended order:

1. Apply to a local/dev Supabase database first.
2. Start local Supabase if Docker is available:

```powershell
npx --yes supabase start
```

3. Apply migrations locally:

```powershell
npx --yes supabase db reset
```

4. Run the permission test script in the local database SQL editor:

```text
supabase/tests/phase1_permissions.sql
```

5. Confirm the active admin allowlist row exists in that database.
6. Only after approval, link the target Supabase project:

```powershell
npx --yes supabase link --project-ref YOUR_PROJECT_REF
```

7. Review pending migrations:

```powershell
npx --yes supabase migration list
```

8. Apply to the approved non-production target first:

```powershell
npx --yes supabase db push
```

9. Repeat permission tests there.
10. Only then, with explicit owner approval, push to Production.

Alternative: paste the migration SQL into the Supabase SQL Editor for the approved project. Do not paste into Production until approved.

No service role key is needed for any of these steps.

---

## 9. Manual actions required from you

1. Review this report and the migration SQL.
2. Confirm that the one active admin allowlist row exists.
3. Decide when/if to apply the migration to a dev/staging Supabase project.
4. Run `supabase/tests/phase1_permissions.sql` there and confirm all notices are `PASS`.
5. Perform the public image URL check.
6. Approve or request changes before Phase 2.

---

## 10. Phase boundary

Phase 1 intentionally stops here.

Not started:

- storefront database reads
- admin UI screens
- TypeScript CRUD layer
- product/category/image management pages
- changes to authentication files
- changes to public pages or visual design

Awaiting explicit approval before Phase 2.
