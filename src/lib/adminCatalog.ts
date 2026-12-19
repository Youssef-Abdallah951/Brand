import { adminAuth } from "./adminAuth";
import type { DbCategoryRow, DbProductImageRow, DbProductRow } from "./dbTypes";

export type AdminCategory = DbCategoryRow;
export type AdminProduct = DbProductRow & { product_images: DbProductImageRow[] };

export interface CategoryInput {
  slug: string;
  name_en: string;
  name_ar: string;
  image: string;
  active: boolean;
  sort_order: number;
}

export interface ProductInput {
  slug: string;
  name_en: string;
  name_ar: string;
  desc_en: string;
  desc_ar: string;
  price: number;
  sale_price: number | null;
  stock: number;
  category_id: string;
  colors: { en: string; ar: string; hex: string }[];
  sizes: string[];
  rating: number;
  reviews_count: number;
  featured: boolean;
  bestseller: boolean;
  tags: string[];
  fabric_en: string | null;
  fabric_ar: string | null;
  ingredients: string | null;
  active: boolean;
  sort_order: number;
}

const PRODUCT_SELECT =
  "id,legacy_id,slug,name_en,name_ar,desc_en,desc_ar,price,sale_price,stock,category_id,colors,sizes,rating,reviews_count,featured,bestseller,tags,fabric_en,fabric_ar,ingredients,active,sort_order,created_at,updated_at,product_images(id,product_id,url,storage_path,alt_en,alt_ar,position,created_at,updated_at)";
const CATEGORY_SELECT = "id,legacy_id,slug,name_en,name_ar,image,active,sort_order,created_at,updated_at";

function requireAdminClient() {
  if (!adminAuth) throw new Error("Supabase admin client is not configured.");
  return adminAuth;
}

function cleanText(value: string): string {
  return value.trim();
}

function cleanOptional(value: string): string | null {
  const v = value.trim();
  return v ? v : null;
}

function isValidSlug(slug: string): boolean {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug);
}

function normalizeTags(tags: string[]): string[] {
  const allowed = new Set(["new", "bestseller"]);
  return Array.from(new Set(tags.map((t) => t.trim()).filter((t) => allowed.has(t))));
}

function normalizeColors(colors: { en: string; ar: string; hex: string }[]) {
  return colors
    .map((c) => ({ en: c.en.trim(), ar: c.ar.trim(), hex: c.hex.trim() }))
    .filter((c) => c.en && c.ar && /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(c.hex));
}

function normalizeSizes(sizes: string[]) {
  return sizes.map((s) => s.trim()).filter(Boolean);
}

export function validateCategoryInput(input: CategoryInput): string[] {
  const errors: string[] = [];
  if (!cleanText(input.name_en)) errors.push("English name is required.");
  if (!cleanText(input.name_ar)) errors.push("Arabic name is required.");
  if (!cleanText(input.slug)) errors.push("Slug is required.");
  else if (!isValidSlug(cleanText(input.slug))) errors.push("Slug must be lowercase letters/numbers with hyphens.");
  if (!Number.isInteger(input.sort_order) || input.sort_order < 0) errors.push("Sort order must be a non-negative integer.");
  return errors;
}

export function validateProductInput(input: ProductInput): string[] {
  const errors: string[] = [];
  if (!cleanText(input.name_en)) errors.push("English name is required.");
  if (!cleanText(input.name_ar)) errors.push("Arabic name is required.");
  if (!cleanText(input.slug)) errors.push("Slug is required.");
  else if (!isValidSlug(cleanText(input.slug))) errors.push("Slug must be lowercase letters/numbers with hyphens.");
  if (!cleanText(input.category_id)) errors.push("Category is required.");
  if (!Number.isFinite(input.price) || input.price <= 0) errors.push("Price must be greater than 0.");
  if (input.sale_price != null) {
    if (!Number.isFinite(input.sale_price) || input.sale_price <= 0) errors.push("Sale price must be greater than 0.");
    if (Number.isFinite(input.sale_price) && input.sale_price >= input.price) errors.push("Sale price must be less than price.");
  }
  if (!Number.isInteger(input.stock) || input.stock < 0) errors.push("Stock must be a non-negative integer.");
  if (!Number.isInteger(input.sort_order) || input.sort_order < 0) errors.push("Sort order must be a non-negative integer.");
  if (!Number.isFinite(input.rating) || input.rating < 0 || input.rating > 5) errors.push("Rating must be between 0 and 5.");
  if (!Number.isInteger(input.reviews_count) || input.reviews_count < 0) errors.push("Reviews count must be a non-negative integer.");
  for (const c of input.colors) {
    if (!c.en.trim() || !c.ar.trim() || !/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(c.hex.trim())) {
      errors.push("Each color needs English name, Arabic name, and valid hex (#RGB/#RRGGBB).");
      break;
    }
  }
  for (const tag of input.tags) {
    if (!["new", "bestseller"].includes(tag)) { errors.push("Tags may only include: new, bestseller."); break; }
  }
  return errors;
}

export async function listAdminCategories(): Promise<AdminCategory[]> {
  const sb = requireAdminClient();
  const { data, error } = await sb
    .from("categories")
    .select(CATEGORY_SELECT)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });
  if (error) throw error;
  return (data ?? []) as AdminCategory[];
}

export async function createCategory(input: CategoryInput): Promise<AdminCategory> {
  const sb = requireAdminClient();
  const payload = {
    slug: cleanText(input.slug),
    name_en: cleanText(input.name_en),
    name_ar: cleanText(input.name_ar),
    image: cleanText(input.image),
    active: Boolean(input.active),
    sort_order: Math.trunc(input.sort_order),
  };
  const { data, error } = await sb.from("categories").insert(payload).select(CATEGORY_SELECT).single();
  if (error) throw error;
  return data as AdminCategory;
}

export async function updateCategory(id: string, input: CategoryInput): Promise<AdminCategory> {
  const sb = requireAdminClient();
  const payload = {
    slug: cleanText(input.slug),
    name_en: cleanText(input.name_en),
    name_ar: cleanText(input.name_ar),
    image: cleanText(input.image),
    active: Boolean(input.active),
    sort_order: Math.trunc(input.sort_order),
  };
  const { data, error } = await sb.from("categories").update(payload).eq("id", id).select(CATEGORY_SELECT).single();
  if (error) throw error;
  return data as AdminCategory;
}

export async function deleteCategory(id: string): Promise<void> {
  const sb = requireAdminClient();
  const { error } = await sb.from("categories").delete().eq("id", id);
  if (error) throw error;
}

export async function listAdminProducts(): Promise<AdminProduct[]> {
  const sb = requireAdminClient();
  const { data, error } = await sb
    .from("products")
    .select(PRODUCT_SELECT)
    .order("created_at", { ascending: false });
  if (error) throw error;
  const rows = (data ?? []) as AdminProduct[];
  for (const p of rows) {
    p.product_images = Array.isArray(p.product_images)
      ? [...p.product_images].sort((a, b) => a.position - b.position || String(a.created_at).localeCompare(String(b.created_at)))
      : [];
  }
  return rows;
}

function toProductPayload(input: ProductInput) {
  return {
    slug: cleanText(input.slug),
    name_en: cleanText(input.name_en),
    name_ar: cleanText(input.name_ar),
    desc_en: (input.desc_en ?? "").trim(),
    desc_ar: (input.desc_ar ?? "").trim(),
    price: input.price,
    sale_price: input.sale_price,
    stock: Math.trunc(input.stock),
    category_id: cleanText(input.category_id),
    colors: normalizeColors(input.colors),
    sizes: normalizeSizes(input.sizes),
    rating: input.rating,
    reviews_count: Math.trunc(input.reviews_count),
    featured: Boolean(input.featured),
    bestseller: Boolean(input.bestseller),
    tags: normalizeTags(input.tags),
    fabric_en: cleanOptional(input.fabric_en ?? ""),
    fabric_ar: cleanOptional(input.fabric_ar ?? ""),
    ingredients: cleanOptional(input.ingredients ?? ""),
    active: Boolean(input.active),
    sort_order: Math.trunc(input.sort_order),
  };
}

function normalizeProductImages(row: AdminProduct): AdminProduct {
  row.product_images = Array.isArray(row.product_images)
    ? [...row.product_images].sort((a, b) => a.position - b.position || String(a.created_at).localeCompare(String(b.created_at)))
    : [];
  return row;
}

export async function createProduct(input: ProductInput): Promise<AdminProduct> {
  const sb = requireAdminClient();
  const { data, error } = await sb.from("products").insert(toProductPayload(input)).select(PRODUCT_SELECT).single();
  if (error) throw error;
  return normalizeProductImages(data as AdminProduct);
}

export async function updateProduct(id: string, input: ProductInput): Promise<AdminProduct> {
  const sb = requireAdminClient();
  const { data, error } = await sb.from("products").update(toProductPayload(input)).eq("id", id).select(PRODUCT_SELECT).single();
  if (error) throw error;
  return normalizeProductImages(data as AdminProduct);
}

export async function deleteProduct(id: string): Promise<void> {
  const sb = requireAdminClient();
  // remove storage objects referenced by product images (best effort; DB rows cascade)
  const { data: imgs } = await sb.from("product_images").select("id,storage_path").eq("product_id", id);
  const paths = (imgs ?? []).map((r: { storage_path?: string | null }) => r.storage_path).filter((p): p is string => Boolean(p));
  if (paths.length > 0) {
    await sb.storage.from("product-images").remove(paths);
  }
  const { error } = await sb.from("products").delete().eq("id", id);
  if (error) throw error;
}

export async function setProductFlags(id: string, flags: Partial<Pick<ProductInput, "active" | "featured" | "bestseller">>): Promise<void> {
  const sb = requireAdminClient();
  const { error } = await sb.from("products").update(flags).eq("id", id);
  if (error) throw error;
}

export interface ProductImageInput {
  product_id: string;
  url: string;
  storage_path: string | null;
  alt_en: string | null;
  alt_ar: string | null;
  position: number;
}

export async function addProductImage(input: ProductImageInput): Promise<DbProductImageRow> {
  const sb = requireAdminClient();
  const { data, error } = await sb.from("product_images").insert(input).select("id,product_id,url,storage_path,alt_en,alt_ar,position,created_at,updated_at").single();
  if (error) throw error;
  return data as DbProductImageRow;
}

export async function updateProductImage(id: string, patch: Partial<Pick<DbProductImageRow, "url" | "storage_path" | "alt_en" | "alt_ar" | "position">>): Promise<DbProductImageRow> {
  const sb = requireAdminClient();
  const { data, error } = await sb.from("product_images").update(patch).eq("id", id).select("id,product_id,url,storage_path,alt_en,alt_ar,position,created_at,updated_at").single();
  if (error) throw error;
  return data as DbProductImageRow;
}

export async function deleteProductImage(image: Pick<DbProductImageRow, "id" | "storage_path">): Promise<void> {
  const sb = requireAdminClient();
  if (image.storage_path) {
    await sb.storage.from("product-images").remove([image.storage_path]);
    // storage remove errors are not always critical if object already gone; DB row delete below is source of truth for admin UI
  }
  const { error } = await sb.from("product_images").delete().eq("id", image.id);
  if (error) throw error;
}

export async function replaceProductImage(
  image: Pick<DbProductImageRow, "id" | "product_id" | "storage_path" | "position">,
  file: File,
): Promise<DbProductImageRow> {
  const sb = requireAdminClient();
  const uploaded = await uploadProductImageFile(image.product_id, file);
  if (image.storage_path) {
    await sb.storage.from("product-images").remove([image.storage_path]);
  }
  return updateProductImage(image.id, { url: uploaded.url, storage_path: uploaded.storage_path });
}

export function validateImageFile(file: File): string | null {
  const allowed = ["image/jpeg", "image/png", "image/webp", "image/avif"];
  if (!allowed.includes(file.type)) return "Unsupported image type. Use JPEG, PNG, WebP, or AVIF.";
  if (file.size > 5 * 1024 * 1024) return "Image is too large. Maximum size is 5 MB.";
  return null;
}

export async function uploadProductImageFile(productId: string, file: File): Promise<{ url: string; storage_path: string }> {
  const sb = requireAdminClient();
  const ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
  const safeExt = ["jpg", "jpeg", "png", "webp", "avif"].includes(ext) ? ext : "jpg";
  const path = `products/${productId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${safeExt}`;
  const { error: uploadError } = await sb.storage.from("product-images").upload(path, file, {
    cacheControl: "3600",
    upsert: false,
    contentType: file.type,
  });
  if (uploadError) throw uploadError;
  const { data } = sb.storage.from("product-images").getPublicUrl(path);
  return { url: data.publicUrl, storage_path: path };
}

export async function reorderProductImages(productId: string, orderedIds: string[]): Promise<void> {
  const sb = requireAdminClient();
  // two-phase update avoids unique (product_id, position) conflicts
  const tempOffset = 100000;
  for (let i = 0; i < orderedIds.length; i++) {
    const { error } = await sb.from("product_images").update({ position: tempOffset + i }).eq("id", orderedIds[i]).eq("product_id", productId);
    if (error) throw error;
  }
  for (let i = 0; i < orderedIds.length; i++) {
    const { error } = await sb.from("product_images").update({ position: i }).eq("id", orderedIds[i]).eq("product_id", productId);
    if (error) throw error;
  }
}

export function formatSupabaseError(err: unknown): string {
  if (!err) return "Unknown error.";
  if (typeof err === "string") return err;
  if (err instanceof Error) return err.message;
  const maybe = err as { message?: string; details?: string; hint?: string; code?: string };
  const parts = [maybe.message, maybe.details, maybe.hint, maybe.code ? `code: ${maybe.code}` : undefined].filter(Boolean);
  return parts.join(" | ") || "Unknown error.";
}
