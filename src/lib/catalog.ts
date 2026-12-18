import type { Category, Product, ProductColor, ProductTag } from "./types";
import type { DbCategoryRow, DbProductImageRow, DbProductWithImagesRow } from "./dbTypes";
import { supabase } from "./supabase";

function toNumber(value: unknown, fallback = 0): number {
  if (typeof value === "number") return Number.isFinite(value) ? value : fallback;
  if (typeof value === "string" && value.trim() !== "") {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
  }
  return fallback;
}

function toOptionalNumber(value: unknown): number | undefined {
  if (value == null || value === "") return undefined;
  const n = toNumber(value, NaN);
  return Number.isFinite(n) ? n : undefined;
}

function toStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((v): v is string => typeof v === "string");
}

function toTags(value: unknown): ProductTag[] {
  return toStringArray(value).filter((tag): tag is ProductTag => tag === "new" || tag === "bestseller");
}

function toColors(value: unknown): ProductColor[] {
  if (!Array.isArray(value)) return [];
  const out: ProductColor[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const en = typeof rec.en === "string" ? rec.en.trim() : "";
    const ar = typeof rec.ar === "string" ? rec.ar.trim() : "";
    const hex = typeof rec.hex === "string" ? rec.hex.trim() : "";
    if (en && ar && hex) out.push({ en, ar, hex });
  }
  return out;
}

function normalizeCategoryImage(value: string | null | undefined): string {
  return typeof value === "string" ? value.trim() : "";
}

function sortImages(rows: DbProductImageRow[] | null | undefined): string[] {
  if (!Array.isArray(rows)) return [];
  return [...rows]
    .filter((row) => row && typeof row.url === "string" && row.url.trim().length > 0)
    .sort((a, b) => {
      const pos = toNumber(a.position, 0) - toNumber(b.position, 0);
      if (pos !== 0) return pos;
      return String(a.created_at ?? "").localeCompare(String(b.created_at ?? ""));
    })
    .map((row) => row.url.trim());
}

export function mapCategoryRow(row: DbCategoryRow): Category {
  return {
    id: row.id,
    slug: row.slug,
    nameEn: row.name_en,
    nameAr: row.name_ar,
    image: normalizeCategoryImage(row.image),
    active: Boolean(row.active),
  };
}

export function mapProductRow(row: DbProductWithImagesRow): Product {
  const salePrice = toOptionalNumber(row.sale_price);
  const price = toNumber(row.price, 0);
  const tags = toTags(row.tags);
  const bestseller = Boolean(row.bestseller);
  const featured = Boolean(row.featured);
  // Preserve both frontend representations: tags array is used by existing UI.
  const normalizedTags = [...tags];
  if (bestseller && !normalizedTags.includes("bestseller")) normalizedTags.push("bestseller");
  // "new" comes from tags column in DB; no synthetic tag added.

  return {
    id: row.id,
    slug: row.slug,
    nameEn: row.name_en,
    nameAr: row.name_ar,
    descEn: row.desc_en ?? "",
    descAr: row.desc_ar ?? "",
    price,
    salePrice: salePrice != null && salePrice > 0 && salePrice < price ? salePrice : undefined,
    stock: Math.max(0, Math.trunc(toNumber(row.stock, 0))),
    categoryId: row.category_id,
    images: sortImages(row.product_images),
    rating: Math.min(5, Math.max(0, toNumber(row.rating, 0))),
    reviewsCount: Math.max(0, Math.trunc(toNumber(row.reviews_count, 0))),
    featured,
    bestseller,
    tags: normalizedTags.length > 0 ? normalizedTags : undefined,
    colors: (() => {
      const colors = toColors(row.colors);
      return colors.length > 0 ? colors : undefined;
    })(),
    fabricEn: row.fabric_en ?? undefined,
    fabricAr: row.fabric_ar ?? undefined,
    active: Boolean(row.active),
    ingredients: row.ingredients ?? undefined,
    createdAt: row.created_at,
  };
}

export interface CatalogLoadResult {
  categories: Category[];
  products: Product[];
  error: string | null;
}

function missingConfigError(): string {
  return "Supabase is not configured.";
}

export async function loadCatalog(): Promise<CatalogLoadResult> {
  if (!supabase) {
    return { categories: [], products: [], error: missingConfigError() };
  }

  const [categoriesRes, productsRes] = await Promise.all([
    supabase
      .from("categories")
      .select("id,legacy_id,slug,name_en,name_ar,image,active,sort_order,created_at,updated_at")
      .eq("active", true)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
    supabase
      .from("products")
      .select(
        "id,legacy_id,slug,name_en,name_ar,desc_en,desc_ar,price,sale_price,stock,category_id,colors,sizes,rating,reviews_count,featured,bestseller,tags,fabric_en,fabric_ar,ingredients,active,sort_order,created_at,updated_at,product_images(id,product_id,url,storage_path,alt_en,alt_ar,position,created_at,updated_at)"
      )
      .eq("active", true)
      .order("created_at", { ascending: false }),
  ]);

  if (categoriesRes.error || productsRes.error) {
    const message = categoriesRes.error?.message || productsRes.error?.message || "Failed to load catalog.";
    return { categories: [], products: [], error: message };
  }

  const categories = ((categoriesRes.data ?? []) as unknown as DbCategoryRow[]).map(mapCategoryRow);
  const products = ((productsRes.data ?? []) as unknown as DbProductWithImagesRow[]).map(mapProductRow);

  return { categories, products, error: null };
}
