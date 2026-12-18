// Static verification for the Phase 1 migration and permission-test file.
// This does not connect to Supabase and never prints secrets.

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const migrationPath = resolve(
  process.cwd(),
  "supabase/migrations/20261218164902_phase1_catalog_schema.sql",
);

const sql = readFileSync(migrationPath, "utf8");

const testPath = resolve(process.cwd(), "supabase/tests/phase1_permissions.sql");
const tests = readFileSync(testPath, "utf8");

const checks = [
  ["CLI-generated migration filename is present", /20261218164902_phase1_catalog_schema\.sql$/.test(migrationPath)],
  ["creates public.categories", /create table if not exists public\.categories\b/i.test(sql)],
  ["creates public.products", /create table if not exists public\.products\b/i.test(sql)],
  ["creates public.product_images", /create table if not exists public\.product_images\b/i.test(sql)],
  ["products use product-level stock", /stock\s+integer not null default 0 check \(stock >= 0\)/i.test(sql)],
  ["products include sizes metadata", /sizes\s+text\[\] not null default '\{\}'/i.test(sql)],
  ["products preserve colors jsonb", /colors\s+jsonb not null default '\[\]'::jsonb/i.test(sql)],
  ["products preserve sale price", /sale_price\s+numeric\(10,2\)/i.test(sql)],
  ["categories include sort order", /sort_order\s+integer not null default 0/i.test(sql)],
  ["products include sort order", /sort_order\s+integer not null default 0/i.test(sql)],
  ["categories RLS enabled", /alter table public\.categories enable row level security;/i.test(sql)],
  ["products RLS enabled", /alter table public\.products enable row level security;/i.test(sql)],
  ["product_images RLS enabled", /alter table public\.product_images enable row level security;/i.test(sql)],
  ["anon SELECT granted on catalog tables", /grant select on public\.categories, public\.products, public\.product_images to anon, authenticated;/i.test(sql)],
  ["admin write grants are limited to authenticated", /grant insert, update, delete on public\.categories, public\.products, public\.product_images to authenticated;/i.test(sql)],
  ["no anon write grant", !/grant[^\n;]*(insert|update|delete)[^\n;]*to anon/i.test(sql)],
  ["public can read published products only", /"jia_products_public_read_published"[\s\S]*?using \(active = true\)/i.test(sql)],
  ["public can read active categories only", /"jia_categories_public_read_active"[\s\S]*?using \(active = true\)/i.test(sql)],
  ["product image public read requires active product", /"jia_product_images_public_read_published"[\s\S]*?p\.active = true/i.test(sql)],
  ["admin policies call allowlist-backed helper", (sql.match(/public\.jia_is_admin\(\)/g) ?? []).length >= 7],
  ["admin helper is SECURITY DEFINER", /security definer/i.test(sql)],
  ["admin helper pins search_path", /set search_path = public, pg_temp/i.test(sql)],
  ["admin helper checks active allowlist row", /lower\(a\.email\) = 'jiastore65@gmail\.com'[\s\S]*?a\.active = true/i.test(sql)],
  ["admin helper checks auth.uid()", /a\.user_id = auth\.uid\(\)/i.test(sql)],
  ["storage bucket created as public", /insert into storage\.buckets \(id, name, public\)[\s\S]*?'product-images', 'product-images', true/i.test(sql)],
  ["storage public read policy exists", /"jia_product_images_public_read"[\s\S]*?for select[\s\S]*?bucket_id = 'product-images'/i.test(sql)],
  ["storage INSERT policy exists for upsert", /"jia_product_images_admin_insert"[\s\S]*?for insert[\s\S]*?public\.jia_is_admin\(\)/i.test(sql)],
  ["storage UPDATE policy exists for upsert", /"jia_product_images_admin_update"[\s\S]*?for update[\s\S]*?public\.jia_is_admin\(\)/i.test(sql)],
  ["storage DELETE policy exists", /"jia_product_images_admin_delete"[\s\S]*?for delete[\s\S]*?public\.jia_is_admin\(\)/i.test(sql)],
  ["no service role key reference", !/SUPABASE_SERVICE_ROLE_KEY|service_role|VITE_[A-Z_]*SERVICE/i.test(sql)],
  ["no privileged VITE_ variable reference", !/VITE_[A-Z_]+/i.test(sql)],
  ["does not recreate admin_allowlist", !/create table if not exists public\.admin_allowlist/i.test(sql)],
  ["does not change admin_self_read policy", !/admin_self_read/i.test(sql)],
  ["does not insert demo catalog rows", !/insert into public\.(products|categories|product_images)\b/i.test(sql)],

  // Permission-test logic checks. Static source assertions only; they do not
  // execute SQL and are not a substitute for running the test script.
  ["permission test file is present", /Phase 1 permission tests for the catalog schema\./i.test(tests)],
  ["four ROW_COUNT assertions for unauthorized UPDATE/DELETE", (tests.match(/get diagnostics affected_rows = row_count;/gi) ?? []).length === 4],
  ["unauthorized UPDATE/DELETE assert affected_rows = 0", (tests.match(/if affected_rows <> 0 then/gi) ?? []).length === 4],
  ["no succeeded boolean after unauthorized UPDATE/DELETE", !/(?:update public\.products|delete from public\.products)[\s\S]{0,250}?succeeded := true;/i.test(tests)],
  ["INSERT denial checks remain exception-based", (tests.match(/succeeded := true;/g) ?? []).length === 3],
  ["temporary anon DML grant is documented and revoked", /test-only grant/i.test(tests) && /grant update, delete on public\.products to anon;/i.test(tests) && /revoke update, delete on public\.products from anon;/i.test(tests)],
  ["no direct SQL DML against storage.objects", !/insert into storage\.objects|update storage\.objects|delete from storage\.objects/i.test(tests)],
  ["Storage API test requirement documented", /actual Supabase Storage HTTP API/i.test(tests) && /anonymous \(no session\)/i.test(tests) && /authenticated non-admin/i.test(tests) && /authorized admin/i.test(tests)],
  ["Storage SQL limitation documented", /Direct deletion from storage tables is not allowed/i.test(tests) && /direct SQL DML is not an actual Storage API authorization/i.test(tests)],
  ["manual Storage API verification referenced", /docs\/phase1-database-security\.md \(section 6\.3\)/i.test(tests)],
  ["no Storage API upload claim in permission test", !/upload\/update\/delete Storage objects/i.test(tests)],
  ["permission test ends with rollback", /rollback;/i.test(tests)],
];

let failures = 0;
for (const [label, ok] of checks) {
  console.log(`${ok ? "PASS" : "FAIL"} ${label}`);
  if (!ok) failures += 1;
}

console.log(`\n${checks.length - failures}/${checks.length} static checks passed.`);
process.exit(failures === 0 ? 0 : 1);
