import type { Category, DeliveryZone, Product } from "./types";

// ---------------------------------------------------------------------------
// CATALOG DATA — frontend-only source of truth for the Jia storefront.
// The previous product collection has been removed. Add new product records
// to SEED_PRODUCTS below when the new collection is ready; all catalog pages,
// filters, search, cards, cart and checkout read from this list automatically.
// Product images live in public/images and are passed through as local paths.
// ---------------------------------------------------------------------------

export const SEED_CATEGORIES: Category[] = [
  { id: "c-chiffon", slug: "chiffon", nameEn: "Chiffon", nameAr: "شيفون", image: "", active: true },
  { id: "c-modal", slug: "modal", nameEn: "Modal", nameAr: "مودال", image: "", active: true },
  { id: "c-satin", slug: "satin", nameEn: "Satin", nameAr: "ساتان", image: "", active: true },
  { id: "c-acc", slug: "accessories", nameEn: "Accessories", nameAr: "إكسسوارات", image: "", active: true },
  { id: "c-gift", slug: "gifts", nameEn: "Gifts", nameAr: "هدايا", image: "", active: true },
];

// No products in the catalog while the new collection is being prepared.
// Add Product records here (same shape as before) to repopulate the storefront.
export const SEED_PRODUCTS: Product[] = [];

export const SEED_ZONES: DeliveryZone[] = [
  { id: "z-cairo", governorateEn: "Cairo", governorateAr: "القاهرة", standardFee: 60, expressFee: 110, etaEn: "2-4 days", etaAr: "2-4 أيام", active: true },
  { id: "z-giza", governorateEn: "Giza", governorateAr: "الجيزة", standardFee: 60, expressFee: 110, etaEn: "2-4 days", etaAr: "2-4 أيام", active: true },
  { id: "z-alex", governorateEn: "Alexandria", governorateAr: "الإسكندرية", standardFee: 70, expressFee: 130, etaEn: "3-5 days", etaAr: "3-5 أيام", active: true },
  { id: "z-other", governorateEn: "Other", governorateAr: "أخرى", standardFee: 80, expressFee: 150, etaEn: "3-6 days", etaAr: "3-6 أيام", active: true },
];
