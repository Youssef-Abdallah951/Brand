export type DbUuid = string;
export type DbTimestamp = string;
export type DbNumeric = string | number;

export interface DbCategoryRow {
  id: DbUuid;
  legacy_id: string | null;
  slug: string;
  name_en: string;
  name_ar: string;
  image: string;
  active: boolean;
  sort_order: number;
  created_at: DbTimestamp;
  updated_at: DbTimestamp;
}

export interface DbProductRow {
  id: DbUuid;
  legacy_id: string | null;
  slug: string;
  name_en: string;
  name_ar: string;
  desc_en: string;
  desc_ar: string;
  price: DbNumeric;
  sale_price: DbNumeric | null;
  stock: number;
  category_id: DbUuid;
  colors: unknown;
  sizes: string[];
  rating: DbNumeric;
  reviews_count: number;
  featured: boolean;
  bestseller: boolean;
  tags: unknown;
  fabric_en: string | null;
  fabric_ar: string | null;
  ingredients: string | null;
  active: boolean;
  sort_order: number;
  created_at: DbTimestamp;
  updated_at: DbTimestamp;
}

export interface DbProductImageRow {
  id: DbUuid;
  product_id: DbUuid;
  url: string;
  storage_path: string | null;
  alt_en: string | null;
  alt_ar: string | null;
  position: number;
  created_at: DbTimestamp;
  updated_at: DbTimestamp;
}

export type DbProductWithImagesRow = DbProductRow & {
  product_images?: DbProductImageRow[] | null;
};
