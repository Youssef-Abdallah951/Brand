/**
 * Valid image sources are direct https:// URLs or local /images/ paths
 * or local site paths ("/images/..." files bundled in public/images).
 */
export function isDirectImageUrl(u: unknown): u is string {
  if (typeof u !== "string") return false;
  const s = u.trim();
  return /^https:\/\//i.test(s) || (s.startsWith("/") && !s.startsWith("//"));
}

/**
 * First valid direct image URL (mirrors the required behavior:
 * first entry with a usable URL, then legacy single-URL field, else "").
 */
export function firstProductImage(
  images: unknown,
  imageUrl?: unknown,
  idx = 0,
): string {
  if (Array.isArray(images)) {
    // Indexed variant (gallery): the requested slot when valid, else first valid.
    const atIdx = images[idx];
    const directAtIdx =
      typeof atIdx === "string" ? atIdx : (atIdx as { url?: unknown } | null)?.url;
    if (isDirectImageUrl(directAtIdx)) return (directAtIdx as string).trim();
    for (const im of images) {
      const u = typeof im === "string" ? im : (im as { url?: unknown } | null)?.url;
      if (isDirectImageUrl(u)) return (u as string).trim();
    }
  }
  if (isDirectImageUrl(imageUrl)) return (imageUrl as string).trim();
  return "";
}

const GENERIC_CATEGORY_IMAGE = "/images/placeholder.webp";

/** Category tile image: stored image first, branded placeholder fallback. */
export function categoryFallbackUrl(_slug?: unknown): string {
  return GENERIC_CATEGORY_IMAGE;
}

/**
 * Resolved tile image for a category: stored `image` first,
 * branded placeholder otherwise (local asset).
 */
export function categoryImageUrl(image: unknown, slug: unknown): string {
  return firstProductImage([image]) || categoryFallbackUrl(slug);
}

/**
 * Graceful <img> failure: swap once to the branded fallback, hide only if
 * the fallback also fails. The card behind keeps its tinted background.
 */
export function onCategoryImgError(
  e: React.SyntheticEvent<HTMLImageElement>,
  fallbackSrc?: string,
): void {
  const el = e.currentTarget;
  if (fallbackSrc && !el.dataset.fbk) {
    el.dataset.fbk = "1";
    el.src = fallbackSrc;
    return;
  }
  el.style.display = "none";
}
