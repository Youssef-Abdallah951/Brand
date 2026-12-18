import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { CartItem, Category, DeliveryZone, Product } from "../lib/types";
import { SEED_ZONES } from "../lib/data";
import { loadCatalog } from "../lib/catalog";
import { useLang } from "../i18n/LanguageContext";

interface Toast { id: number; msg: string }
interface ShopState {
  products: Product[];
  productsLoading: boolean;
  productsError: string | null;
  reloadProducts: () => void;
  categories: Category[];
  zones: DeliveryZone[];
  cart: CartItem[];
  wishlist: string[];
  toasts: Toast[];
  addToCart: (id: string, qty?: number, notes?: string, color?: string) => void;
  removeFromCart: (lineId: string) => void;
  setQty: (lineId: string, qty: number) => void;
  clearCart: () => void;
  subtotalOf: () => number;
  toggleWish: (id: string) => void;
  cartCount: number;
  pushToast: (msg: string) => void;
  productById: (id: string) => Product | undefined;
  cartOpen: boolean;
  setCartOpen: (open: boolean) => void;
  quickView: Product | null;
  setQuickView: (p: Product | null) => void;
}

const Ctx = createContext<ShopState | null>(null);

function readJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

/** Stable key for a cart line: product + selected colour variant. */
export function lineId(productId: string, color?: string): string {
  return color ? `${productId}||${color}` : productId;
}

export function ShopProvider({ children }: { children: ReactNode }) {
  const { lang } = useLang();
  const [products, setProducts] = useState<Product[]>([]);
  const [productsLoading, setProductsLoading] = useState(true);
  const [productsError, setProductsError] = useState<string | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [zones] = useState<DeliveryZone[]>(SEED_ZONES);
  const [cart, setCart] = useState<CartItem[]>(() => readJSON("lumiere_cart", []));
  const [wishlist, setWishlist] = useState<string[]>(() => readJSON("lumiere_wish", []));
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [quickView, setQuickView] = useState<Product | null>(null);
  const requestRef = useRef(0);

  const applyCatalogResult = useCallback((requestId: number, result: { products: Product[]; categories: Category[]; error: string | null }) => {
    if (requestRef.current !== requestId) return;
    setProducts(result.products);
    setCategories(result.categories);
    setProductsError(result.error);
    setProductsLoading(false);
  }, []);

  useEffect(() => {
    // Initial load: state already starts in loading mode.
    const requestId = ++requestRef.current;
    void loadCatalog()
      .then((result) => applyCatalogResult(requestId, result))
      .catch((err: unknown) => {
        if (requestRef.current !== requestId) return;
        setProducts([]);
        setCategories([]);
        setProductsError(err instanceof Error ? err.message : "Failed to load catalog.");
        setProductsLoading(false);
      });
  }, [applyCatalogResult]);

  const reloadProducts = useCallback(() => {
    const requestId = ++requestRef.current;
    setProductsLoading(true);
    setProductsError(null);
    void loadCatalog()
      .then((result) => applyCatalogResult(requestId, result))
      .catch((err: unknown) => {
        if (requestRef.current !== requestId) return;
        setProducts([]);
        setCategories([]);
        setProductsError(err instanceof Error ? err.message : "Failed to load catalog.");
        setProductsLoading(false);
      });
  }, [applyCatalogResult]);

  useEffect(() => {
    try { localStorage.setItem("lumiere_cart", JSON.stringify(cart)); } catch { /*noop*/ }
  }, [cart]);
  useEffect(() => {
    try { localStorage.setItem("lumiere_wish", JSON.stringify(wishlist)); } catch { /*noop*/ }
  }, [wishlist]);

  // Toast timers are tracked so unmount never leaves dangling setState.
  const timers = useRef<number[]>([]);
  useEffect(() => () => { timers.current.forEach((t) => clearTimeout(t)); }, []);

  const pushToast = useCallback((msg: string) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, msg }]);
    const timer = window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 2600);
    timers.current.push(timer);
  }, []);

  const value = useMemo<ShopState>(() => ({
    products, productsLoading, productsError, categories, zones, cart, wishlist, toasts, pushToast,
    reloadProducts,
    cartCount: cart.reduce((s, c) => s + c.qty, 0),
    productById: (id) => products.find((p) => p.id === id || p.slug === id),
    addToCart: (id, qty = 1, notes, color) => {
      // Per-line quantity never exceeds the product's live stock value.
      const stock = products.find((p) => p.id === id || p.slug === id)?.stock ?? 99;
      setCart((c) => {
        const lid = lineId(id, color);
        const f = c.find((x) => lineId(x.productId, x.color) === lid);
        if (f) {
          return c.map((x) =>
            lineId(x.productId, x.color) === lid
              ? { ...x, qty: Math.min(stock, x.qty + qty), notes: notes ?? x.notes }
              : x,
          );
        }
        return [...c, { productId: id, qty: Math.min(stock, Math.max(1, qty)), notes, color }];
      });
      // Friendly stock notice when the requested amount had to be capped.
      const had = cart.find((x) => lineId(x.productId, x.color) === lineId(id, color))?.qty ?? 0;
      if (stock > 0 && had + qty > stock) {
        const msg = lang === "ar"
          ? `�?�?�?�?�?�? �?�?�?�?�?�?�? �?�? �?���? �?�?�?�?�?�? ${stock} �?�?��.`
          : `Only ${stock} units of this item are in stock.`;
        pushToast(msg);
      }
    },
    removeFromCart: (lid) => setCart((c) => c.filter((x) => lineId(x.productId, x.color) !== lid)),
    setQty: (lid, qty) => {
      const prodId = lid.split("||")[0];
      const stock = products.find((p) => p.id === prodId)?.stock ?? 99;
      if (qty > 0 && qty > stock) {
        const msg = lang === "ar"
          ? `�?�?�?�?�?�? �?�?�?�?�?�?�? �?�? �?���? �?�?�?�?�?�? ${stock} �?�?��.`
          : `Only ${stock} units of this item are in stock.`;
        pushToast(msg);
      }
      setCart((c) =>
        qty <= 0
          ? c.filter((x) => lineId(x.productId, x.color) !== lid)
          : c.map((x) => (lineId(x.productId, x.color) === lid ? { ...x, qty: Math.min(stock, qty) } : x)),
      );
    },
    clearCart: () => setCart([]),
    subtotalOf: () =>
      cart.reduce((s, item) => {
        const p = products.find((x) => x.id === item.productId);
        if (!p) return s;
        const unit = p.salePrice && p.salePrice < p.price ? p.salePrice : p.price;
        return s + unit * item.qty;
      }, 0),
    toggleWish: (id) => setWishlist((w) => (w.includes(id) ? w.filter((x) => x !== id) : [...w, id])),
    cartOpen, setCartOpen, quickView, setQuickView,
  }), [products, productsLoading, productsError, categories, zones, cart, wishlist, toasts, pushToast, reloadProducts, cartOpen, quickView, lang]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useShop(): ShopState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useShop outside provider");
  return v;
}
