import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useLang } from "../i18n/LanguageContext";
import { t } from "../i18n/translations";
import { adminAuth, signOutAdmin, verifyAdminAccess } from "../lib/adminAuth";
import {
  addProductImage,
  createCategory,
  createProduct,
  deleteCategory,
  deleteProduct,
  deleteProductImage,
  formatSupabaseError,
  listAdminCategories,
  listAdminProducts,
  reorderProductImages,
  replaceProductImage,
  setProductFlags,
  updateCategory,
  updateProduct,
  updateProductImage,
  uploadProductImageFile,
  validateCategoryInput,
  validateImageFile,
  validateProductInput,
  type AdminCategory,
  type AdminProduct,
  type CategoryInput,
  type ProductInput,
} from "../lib/adminCatalog";
import { usePageMeta } from "../lib/meta";
import { AlertIcon, CheckIcon, LockIcon } from "../components/icons";

type Gate = "verifying" | "allowed" | "unavailable";
type Tab = "overview" | "products" | "categories";

const emptyCategory = (): CategoryInput => ({ slug: "", name_en: "", name_ar: "", image: "", active: true, sort_order: 0 });
const emptyProduct = (category_id = ""): ProductInput => ({
  slug: "", name_en: "", name_ar: "", desc_en: "", desc_ar: "", price: 0, sale_price: null, stock: 0,
  category_id, colors: [], sizes: [], rating: 0, reviews_count: 0, featured: false, bestseller: false,
  tags: [], fabric_en: "", fabric_ar: "", ingredients: "", active: false, sort_order: 0,
});

function slugify(v: string) {
  return v.toLowerCase().trim().replace(/[^a-z0-9\s-]/g, "").replace(/\s+/g, "-").replace(/-+/g, "-");
}

function localizeValidation(errors: string[], lang: "en" | "ar"): string {
  if (lang !== "ar") return errors.join(" ");
  const map: Record<string, string> = {
    "English name is required.": "الاسم بالإنجليزية مطلوب.",
    "Arabic name is required.": "الاسم بالعربية مطلوب.",
    "Slug is required.": "الرابط المختصر (Slug) مطلوب.",
    "Slug must be lowercase letters/numbers with hyphens.": "الرابط المختصر يجب أن يكون أحرفًا إنجليزية صغيرة أو أرقامًا أو شرطات فقط.",
    "Category is required.": "اختيار الفئة مطلوب.",
    "Price must be greater than 0.": "السعر يجب أن يكون أكبر من 0.",
    "Sale price must be greater than 0.": "سعر العرض يجب أن يكون أكبر من 0.",
    "Sale price must be less than price.": "سعر العرض يجب أن يكون أقل من السعر الأساسي.",
    "Stock must be a non-negative integer.": "المخزون يجب أن يكون رقمًا صحيحًا لا يقل عن 0.",
    "Sort order must be a non-negative integer.": "ترتيب العرض يجب أن يكون رقمًا صحيحًا لا يقل عن 0.",
    "Rating must be between 0 and 5.": "التقييم يجب أن يكون بين 0 و5.",
    "Reviews count must be a non-negative integer.": "عدد المراجعات يجب أن يكون رقمًا صحيحًا لا يقل عن 0.",
    "Each color needs English name, Arabic name, and valid hex (#RGB/#RRGGBB).": "كل لون يحتاج اسمًا بالإنجليزية واسمًا بالعربية وكود لون HEX صحيحًا (مثل #C8A96A).",
    "Tags may only include: new, bestseller.": "الوسوم المسموح بها فقط: new و bestseller.",
  };
  return errors.map((e) => map[e] ?? e).join(" ");
}

function localizeImageError(msg: string, lang: "en" | "ar"): string {
  if (lang !== "ar") return msg;
  if (msg.includes("Unsupported image type")) return "نوع الصورة غير مدعوم. الأنواع المسموح بها: JPEG أو PNG أو WebP أو AVIF.";
  if (msg.includes("Maximum size is 5 MB")) return "حجم الصورة كبير جدًا. الحد الأقصى 5 ميجابايت.";
  return msg;
}

function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <label className="grid gap-1.5 text-sm">
      <span className="font-medium text-ink dark:text-[#f3ede3]">{label}</span>
      {children}
      {hint ? <span className="text-xs text-mute dark:text-[#a89f92]">{hint}</span> : null}
    </label>
  );
}
function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
  const { className, ...rest } = props;
  return <input {...rest} className={`min-h-11 w-full rounded-2xl border border-line dark:border-[#2e2822] bg-white dark:bg-[#1c1815] px-3 text-sm text-ink dark:text-[#f3ede3] outline-none focus:border-bronze ${className ?? ""}`} />;
}
function TextArea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const { className, ...rest } = props;
  return <textarea {...rest} className={`w-full rounded-2xl border border-line dark:border-[#2e2822] bg-white dark:bg-[#1c1815] px-3 py-2 text-sm text-ink dark:text-[#f3ede3] outline-none focus:border-bronze ${className ?? ""}`} />;
}
function Select(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  const { className, ...rest } = props;
  return <select {...rest} className={`min-h-11 w-full rounded-2xl border border-line dark:border-[#2e2822] bg-white dark:bg-[#1c1815] px-3 text-sm text-ink dark:text-[#f3ede3] outline-none focus:border-bronze ${className ?? ""}`} />;
}
function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="inline-flex items-center gap-2 text-sm text-ink dark:text-[#f3ede3]">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4 accent-[#8a5a3a]" />
      {label}
    </label>
  );
}
function Btn(props: React.ButtonHTMLAttributes<HTMLButtonElement> & { tone?: "primary" | "ghost" | "danger" }) {
  const { tone = "ghost", className, ...rest } = props;
  const cls = tone === "primary"
    ? "bg-bronze text-white hover:bg-bronze-deep"
    : tone === "danger"
      ? "border border-red-300 text-red-700 dark:border-red-900/50 dark:text-red-300 bg-white dark:bg-[#1c1815] hover:bg-red-50 dark:hover:bg-red-950/20"
      : "border border-line dark:border-[#2e2822] bg-white dark:bg-[#1c1815] text-ink dark:text-[#f3ede3] hover:bg-sand dark:hover:bg-[#201a15]";
  return <button {...rest} className={`inline-flex min-h-10 items-center justify-center rounded-full px-4 text-sm font-bold transition disabled:opacity-60 ${cls} ${className ?? ""}`} />;
}

function StatCard({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="rounded-3xl border border-line dark:border-[#2e2822] bg-white dark:bg-[#171412] soft-shadow p-5">
      <div className="text-sm text-mute dark:text-[#a89f92]">{label}</div>
      <div className="mt-2 text-3xl font-bold text-ink dark:text-[#f3ede3]">{value}</div>
    </div>
  );
}

export default function AdminDashboard() {
  const { lang } = useLang();
  usePageMeta(`${t("adminDashboardTitle", lang)} | Jia`);
  const navigate = useNavigate();
  const [gate, setGate] = useState<Gate>("verifying");
  const [email, setEmail] = useState("");
  const [tab, setTab] = useState<Tab>("overview");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [categories, setCategories] = useState<AdminCategory[]>([]);
  const [products, setProducts] = useState<AdminProduct[]>([]);

  const refresh = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const [cats, prods] = await Promise.all([listAdminCategories(), listAdminProducts()]);
      setCategories(cats);
      setProducts(prods);
    } catch (err) {
      setError(formatSupabaseError(err));
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void (async () => {
      for (let i = 0; i < 5; i++) {
        const session = adminAuth ? (await adminAuth.auth.getSession()).data.session : null;
        if (session?.access_token) break;
        await new Promise((resolve) => setTimeout(resolve, 120 * (i + 1)));
      }
      const r = await verifyAdminAccess();
      if (r.ok) {
        setEmail(r.email);
        setGate("allowed");
        await refresh();
        return;
      }
      if (r.reason === "unavailable") {
        setGate("unavailable");
        return;
      }
      try { await signOutAdmin(); } catch { /* noop */ }
      navigate("/admin/login", { replace: true, state: r.reason === "forbidden" ? { reason: "forbidden" } : null });
    })();
  }, [navigate, refresh]);

  const signOut = async () => { await signOutAdmin(); window.location.assign("/admin/login"); };
  const onChanged = async (msg: string) => { setNotice(msg); setError(null); await refresh(true); };
  const onError = (msg: string) => { setError(msg); setNotice(null); };

  const stats = useMemo(() => {
    const total = products.length;
    const published = products.filter((p) => p.active).length;
    const draft = total - published;
    const lowStock = products.filter((p) => p.active && p.stock > 0 && p.stock <= 5).length;
    const outOfStock = products.filter((p) => p.stock <= 0).length;
    return { total, published, draft, categories: categories.length, lowStock, outOfStock };
  }, [products, categories]);

  const card = "rounded-3xl border border-line dark:border-[#2e2822] bg-white dark:bg-[#171412] soft-shadow";

  if (gate === "verifying") {
    return (
      <main className="min-h-screen bg-white dark:bg-black text-ink dark:text-[#f3ede3] grid place-items-center px-4 py-12">
        <div className="w-full max-w-xl rounded-3xl border border-line dark:border-[#2e2822] bg-cream dark:bg-[#191512] soft-shadow p-7 sm:p-10 text-center" aria-live="polite">
          <div className="w-14 h-14 rounded-full bg-sand dark:bg-[#201a15] grid place-items-center text-bronze mx-auto"><LockIcon className="w-7 h-7" /></div>
          <h1 className="font-display t-h3 font-bold mt-5">{t("adminVerifying", lang)}</h1>
          <div className="mx-auto mt-5 h-1 w-28 rounded-full bg-line dark:bg-[#2e2822] overflow-hidden"><span className="block h-full w-1/2 bg-bronze animate-pulse" /></div>
        </div>
      </main>
    );
  }

  if (gate === "unavailable") {
    return (
      <main className="min-h-screen bg-white dark:bg-black text-ink dark:text-[#f3ede3] grid place-items-center px-4 py-12">
        <div className="w-full max-w-xl rounded-3xl border border-line dark:border-[#2e2822] bg-cream dark:bg-[#191512] soft-shadow p-7 sm:p-10 text-center" role="alert">
          <AlertIcon className="w-9 h-9 mx-auto text-clay" />
          <h1 className="font-display t-h3 font-bold mt-4">{t("adminDeniedTitle", lang)}</h1>
          <p className="text-sm text-mute dark:text-[#a89f92] leading-relaxed mt-2">{t("adminUnavailable", lang)}</p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button onClick={() => window.location.reload()} className="min-h-[44px] px-6 rounded-full bg-ink dark:bg-[#f3ede3] text-[#f3ede3] dark:text-ink font-bold text-sm hover:bg-bronze-deep transition btn-press">{t("adminRetry", lang)}</button>
            <Link to="/" className="min-h-[44px] inline-flex items-center px-6 rounded-full border border-line dark:border-[#2e2822] font-bold text-sm hover:bg-sand dark:hover:bg-[#201a15] transition">{t("adminBackToStore", lang)}</Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-[70vh] bg-sand/55 dark:bg-[#100d0b]">
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        <header className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.24em] text-bronze dark:text-[#d6b98a]">Jia Admin</p>
            <h1 className="mt-2 font-display text-3xl font-bold text-ink dark:text-[#f3ede3]">{lang === "ar" ? "لوحة إدارة المتجر" : "Store Dashboard"}</h1>
            <p className="mt-2 text-sm text-mute dark:text-[#a89f92]">{lang === "ar" ? "إدارة المنتجات والفئات والصور والمخزون." : "Manage products, categories, images, and inventory."}</p>
            {email && <p className="mt-2 text-xs text-mute dark:text-[#a89f92]">{t("adminSignedInAs", lang)} <span className="font-semibold text-ink dark:text-[#f3ede3]">{email}</span></p>}
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to="/" className="inline-flex min-h-11 items-center rounded-full border border-line dark:border-[#2e2822] bg-white dark:bg-[#1c1815] px-4 text-sm font-bold text-ink dark:text-[#f3ede3]">{lang === "ar" ? "العودة للمتجر" : "Back to store"}</Link>
            <button type="button" onClick={() => void refresh()} className="inline-flex min-h-11 items-center rounded-full border border-line dark:border-[#2e2822] bg-white dark:bg-[#1c1815] px-4 text-sm font-bold text-ink dark:text-[#f3ede3]">{lang === "ar" ? "تحديث" : "Refresh"}</button>
            <button type="button" onClick={() => void signOut()} className="inline-flex min-h-11 items-center rounded-full bg-ink dark:bg-[#f3ede3] px-4 text-sm font-bold text-[#f3ede3] dark:text-[#1a1411]">{t("adminLogout", lang)}</button>
          </div>
        </header>

        <div className="mt-6 flex flex-wrap gap-2">
          {(["overview", "products", "categories"] as Tab[]).map((key) => {
            const label = key === "overview" ? (lang === "ar" ? "نظرة عامة" : "Overview") : key === "products" ? (lang === "ar" ? "المنتجات" : "Products") : (lang === "ar" ? "الفئات" : "Categories");
            return (
              <button key={key} type="button" onClick={() => { setTab(key); setNotice(null); setError(null); }} className={`min-h-11 rounded-full px-5 text-sm font-bold transition ${tab === key ? "bg-bronze text-white" : "border border-line dark:border-[#2e2822] bg-white dark:bg-[#1c1815] text-ink dark:text-[#f3ede3]"}`}>
                {label}
              </button>
            );
          })}
        </div>

        {notice && <div className="mt-4 rounded-2xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800 dark:border-green-900/40 dark:bg-green-950/20 dark:text-green-300 flex items-start gap-2"><CheckIcon className="w-4 h-4 mt-0.5 shrink-0" /><span>{notice}</span></div>}
        {error && <div className="mt-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/40 dark:bg-red-950/20 dark:text-red-300" role="alert">{error}</div>}
        {loading && <div className={`${card} mt-4 p-6 text-sm text-mute dark:text-[#a89f92]`}>{lang === "ar" ? "جارٍ التحميل..." : "Loading..."}</div>}

        {!loading && tab === "overview" && (
          <section className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <StatCard label={lang === "ar" ? "إجمالي المنتجات" : "Total products"} value={stats.total} />
            <StatCard label={lang === "ar" ? "المنتجات المنشورة" : "Published"} value={stats.published} />
            <StatCard label={lang === "ar" ? "المسودات" : "Drafts"} value={stats.draft} />
            <StatCard label={lang === "ar" ? "الفئات" : "Categories"} value={stats.categories} />
            <StatCard label={lang === "ar" ? "مخزون منخفض" : "Low stock"} value={stats.lowStock} />
            <StatCard label={lang === "ar" ? "نفد من المخزون" : "Out of stock"} value={stats.outOfStock} />
          </section>
        )}

        {!loading && tab === "categories" && <CategoriesManager categories={categories} onChanged={onChanged} onError={onError} />}
        {!loading && tab === "products" && <ProductsManager products={products} categories={categories} onChanged={onChanged} onError={onError} />}
      </div>
    </main>
  );
}

function CategoriesManager({ categories, onChanged, onError }: { categories: AdminCategory[]; onChanged: (msg: string) => Promise<void>; onError: (msg: string) => void }) {
  const { lang } = useLang();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<CategoryInput>(emptyCategory());
  const [saving, setSaving] = useState(false);

  const startEdit = (c: AdminCategory) => { setEditingId(c.id); setForm({ slug: c.slug, name_en: c.name_en, name_ar: c.name_ar, image: c.image ?? "", active: c.active, sort_order: c.sort_order }); };
  const reset = () => { setEditingId(null); setForm(emptyCategory()); };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errors = validateCategoryInput(form);
    if (errors.length) return onError(localizeValidation(errors, lang));
    setSaving(true);
    try {
      if (editingId) await updateCategory(editingId, form);
      else await createCategory(form);
      await onChanged(editingId ? (lang === "ar" ? "تم تحديث الفئة بنجاح." : "Category updated.") : (lang === "ar" ? "تمت إضافة الفئة بنجاح." : "Category created."));
      reset();
    } catch (err) { onError(formatSupabaseError(err)); } finally { setSaving(false); }
  };

  const remove = async (c: AdminCategory) => {
    const name = lang === "ar" ? (c.name_ar || c.name_en) : c.name_en;
    if (!window.confirm(lang === "ar" ? `هل تريد حذف فئة "${name}"؟` : `Delete category "${name}"?`)) return;
    try {
      await deleteCategory(c.id);
      await onChanged(lang === "ar" ? "تم حذف الفئة." : "Category deleted.");
      if (editingId === c.id) reset();
    } catch (err) {
      const msg = formatSupabaseError(err);
      const lower = msg.toLowerCase();
      onError(lower.includes("foreign key") || lower.includes("violat") || lower.includes("still referenced")
        ? (lang === "ar" ? "لا يمكن حذف هذه الفئة لأنها مرتبطة بمنتجات. انقل المنتجات إلى فئة أخرى أو احذفها أولًا." : "Cannot delete this category because products are linked to it. Reassign or remove linked products first.")
        : msg);
    }
  };

  return (
    <div className="mt-6 grid gap-6 xl:grid-cols-[420px_1fr]">
      <form onSubmit={submit} className="rounded-3xl border border-line dark:border-[#2e2822] bg-white dark:bg-[#171412] p-5 soft-shadow grid gap-4 content-start">
        <h2 className="font-display text-xl font-bold text-ink dark:text-[#f3ede3]">{editingId ? (lang === "ar" ? "تعديل الفئة" : "Edit Category") : (lang === "ar" ? "إضافة فئة جديدة" : "Add Category")}</h2>
        <Field label={lang === "ar" ? "الاسم (بالإنجليزية)" : "Name (English)"}><Input value={form.name_en} onChange={(e) => setForm({ ...form, name_en: e.target.value, slug: editingId ? form.slug : slugify(e.target.value) || form.slug })} required /></Field>
        <Field label={lang === "ar" ? "الاسم (بالعربية)" : "Name (Arabic)"}><Input value={form.name_ar} onChange={(e) => setForm({ ...form, name_ar: e.target.value })} required /></Field>
        <Field label={lang === "ar" ? "الرابط المختصر (Slug)" : "Slug"} hint={lang === "ar" ? "أحرف إنجليزية صغيرة وأرقام وشرطات فقط." : "Lowercase letters, numbers, and hyphens only."}><Input value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} placeholder="hair-care" required /></Field>
        <Field label={lang === "ar" ? "رابط الصورة / مسارها" : "Image URL / path"}><Input value={form.image} onChange={(e) => setForm({ ...form, image: e.target.value })} placeholder="https://..." /></Field>
        <Field label={lang === "ar" ? "ترتيب العرض" : "Sort order"}><Input type="number" min={0} value={form.sort_order} onChange={(e) => setForm({ ...form, sort_order: Number(e.target.value) })} /></Field>
        <Check label={lang === "ar" ? "مفعّلة (ظاهرة في المتجر)" : "Active (visible in store)"} checked={form.active} onChange={(v) => setForm({ ...form, active: v })} />
        <div className="flex gap-2 flex-wrap">
          <Btn type="submit" tone="primary" disabled={saving}>{saving ? "..." : (editingId ? (lang === "ar" ? "حفظ التعديلات" : "Save changes") : (lang === "ar" ? "إضافة الفئة" : "Create category"))}</Btn>
          {editingId && <Btn type="button" onClick={reset}>{lang === "ar" ? "إلغاء" : "Cancel"}</Btn>}
        </div>
      </form>

      <div className="rounded-3xl border border-line dark:border-[#2e2822] bg-white dark:bg-[#171412] p-5 soft-shadow overflow-x-auto">
        <h2 className="font-display text-xl font-bold text-ink dark:text-[#f3ede3] mb-4">{lang === "ar" ? "الفئات" : "Categories"}</h2>
        {categories.length === 0 ? <p className="text-sm text-mute dark:text-[#a89f92]">{lang === "ar" ? "لا توجد فئات بعد." : "No categories yet."}</p> : (
          <table className="w-full min-w-[640px] text-sm">
            <thead><tr className="text-start border-b border-line dark:border-[#2e2822] text-mute dark:text-[#a89f92]"><th className="py-2 pe-3">{lang === "ar" ? "الاسم" : "Name"}</th><th className="py-2 pe-3">{lang === "ar" ? "الرابط المختصر" : "Slug"}</th><th className="py-2 pe-3">{lang === "ar" ? "الترتيب" : "Sort"}</th><th className="py-2 pe-3">{lang === "ar" ? "الحالة" : "Status"}</th><th className="py-2">{lang === "ar" ? "الإجراءات" : "Actions"}</th></tr></thead>
            <tbody>
              {categories.map((c) => (
                <tr key={c.id} className="border-b border-line/70 dark:border-[#2e2822]/70 align-top">
                  <td className="py-3 pe-3"><div className="font-semibold text-ink dark:text-[#f3ede3]">{c.name_en}</div><div className="text-xs text-mute dark:text-[#a89f92]">{c.name_ar}</div></td>
                  <td className="py-3 pe-3 text-mute dark:text-[#a89f92]">{c.slug}</td>
                  <td className="py-3 pe-3">{c.sort_order}</td>
                  <td className="py-3 pe-3">{c.active ? <span className="text-green-700 dark:text-green-400">{lang === "ar" ? "مفعّلة" : "Active"}</span> : <span className="text-mute dark:text-[#a89f92]">{lang === "ar" ? "غير مفعّلة" : "Inactive"}</span>}</td>
                  <td className="py-3"><div className="flex gap-2 flex-wrap"><Btn type="button" onClick={() => startEdit(c)}>{lang === "ar" ? "تعديل" : "Edit"}</Btn><Btn type="button" tone="danger" onClick={() => void remove(c)}>{lang === "ar" ? "حذف" : "Delete"}</Btn></div></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

function ProductsManager({ products, categories, onChanged, onError }: { products: AdminProduct[]; categories: AdminCategory[]; onChanged: (msg: string) => Promise<void>; onError: (msg: string) => void }) {
  const { lang } = useLang();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ProductInput>(emptyProduct(categories[0]?.id ?? ""));
  const [saving, setSaving] = useState(false);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [sortBy, setSortBy] = useState<"newest" | "name" | "price" | "stock" | "sort_order">("newest");
  const [page, setPage] = useState(1);
  const [imageBusy, setImageBusy] = useState(false);
  const pageSize = 10;

  const editing = useMemo(() => products.find((p) => p.id === editingId) ?? null, [products, editingId]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = products.filter((p) => {
      if (statusFilter === "active" && !p.active) return false;
      if (statusFilter === "inactive" && p.active) return false;
      if (categoryFilter !== "all" && p.category_id !== categoryFilter) return false;
      if (!q) return true;
      return [p.name_en, p.name_ar, p.slug].some((v) => (v ?? "").toLowerCase().includes(q));
    });
    list.sort((a, b) => {
      if (sortBy === "name") return a.name_en.localeCompare(b.name_en);
      if (sortBy === "price") return Number(a.price) - Number(b.price);
      if (sortBy === "stock") return a.stock - b.stock;
      if (sortBy === "sort_order") return a.sort_order - b.sort_order || a.name_en.localeCompare(b.name_en);
      return String(b.created_at).localeCompare(String(a.created_at));
    });
    return list;
  }, [products, query, statusFilter, categoryFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  const startEdit = (p: AdminProduct) => {
    setEditingId(p.id);
    setForm({
      slug: p.slug, name_en: p.name_en, name_ar: p.name_ar, desc_en: p.desc_en ?? "", desc_ar: p.desc_ar ?? "",
      price: Number(p.price), sale_price: p.sale_price == null || p.sale_price === "" ? null : Number(p.sale_price), stock: p.stock,
      category_id: p.category_id, colors: Array.isArray(p.colors) ? (p.colors as { en: string; ar: string; hex: string }[]) : [], sizes: p.sizes ?? [],
      rating: Number(p.rating ?? 0), reviews_count: p.reviews_count ?? 0, featured: p.featured, bestseller: p.bestseller,
      tags: Array.isArray(p.tags) ? (p.tags as string[]) : [], fabric_en: p.fabric_en ?? "", fabric_ar: p.fabric_ar ?? "", ingredients: p.ingredients ?? "",
      active: p.active, sort_order: p.sort_order ?? 0,
    });
  };
  const reset = () => { setEditingId(null); setForm(emptyProduct(categories[0]?.id ?? "")); };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errors = validateProductInput(form);
    if (errors.length) return onError(localizeValidation(errors, lang));
    setSaving(true);
    try {
      if (editingId) {
        await updateProduct(editingId, form);
        await onChanged(lang === "ar" ? "تم حفظ تعديلات المنتج." : "Product updated.");
      } else {
        const created = await createProduct(form);
        await onChanged(lang === "ar" ? "تمت إضافة المنتج بنجاح. يمكنك الآن رفع صوره." : "Product created. You can now add images.");
        startEdit(created);
      }
    } catch (err) { onError(formatSupabaseError(err)); } finally { setSaving(false); }
  };

  const remove = async (p: AdminProduct) => {
    const name = lang === "ar" ? (p.name_ar || p.name_en) : p.name_en;
    if (!window.confirm(lang === "ar" ? `هل تريد حذف المنتج "${name}"؟ سيتم حذف صوره أيضًا.` : `Delete product "${name}"? Its images will also be removed.`)) return;
    try { await deleteProduct(p.id); await onChanged(lang === "ar" ? "تم حذف المنتج." : "Product deleted."); if (editingId === p.id) reset(); }
    catch (err) { onError(formatSupabaseError(err)); }
  };

  const toggle = async (p: AdminProduct, patch: Partial<Pick<ProductInput, "active" | "featured" | "bestseller">>) => {
    try { await setProductFlags(p.id, patch); await onChanged(lang === "ar" ? "تم تحديث حالة المنتج." : "Product updated."); }
    catch (err) { onError(formatSupabaseError(err)); }
  };

  const uploadImages = async (files: FileList | null) => {
    if (!files || !editing) return;
    setImageBusy(true);
    try {
      const existing = [...(editing.product_images ?? [])].sort((a,b)=>a.position-b.position);
      let pos = existing.length ? Math.max(...existing.map((i) => i.position)) + 1 : 0;
      for (const file of Array.from(files)) {
        const err = validateImageFile(file);
        if (err) throw new Error(localizeImageError(err, lang));
        const uploaded = await uploadProductImageFile(editing.id, file);
        await addProductImage({ product_id: editing.id, url: uploaded.url, storage_path: uploaded.storage_path, alt_en: null, alt_ar: null, position: pos++ });
      }
      await onChanged(lang === "ar" ? "تم رفع الصور بنجاح." : "Images uploaded.");
    } catch (err) { onError(formatSupabaseError(err)); } finally { setImageBusy(false); }
  };

  const replaceImage = async (imageId: string, file: File | null) => {
    if (!file || !editing) return;
    const image = editing.product_images.find((i) => i.id === imageId);
    if (!image) return;
    const err = validateImageFile(file);
    if (err) return onError(localizeImageError(err, lang));
    setImageBusy(true);
    try { await replaceProductImage(image, file); await onChanged(lang === "ar" ? "تم استبدال الصورة." : "Image replaced."); }
    catch (e) { onError(formatSupabaseError(e)); } finally { setImageBusy(false); }
  };

  const removeImage = async (imageId: string) => {
    if (!editing) return;
    const image = editing.product_images.find((i) => i.id === imageId);
    if (!image || !window.confirm(lang === "ar" ? "هل تريد حذف هذه الصورة؟" : "Delete this image?")) return;
    setImageBusy(true);
    try {
      await deleteProductImage(image);
      const remaining = editing.product_images.filter((i) => i.id !== imageId).sort((a,b)=>a.position-b.position).map((i) => i.id);
      if (remaining.length) await reorderProductImages(editing.id, remaining);
      await onChanged(lang === "ar" ? "تم حذف الصورة." : "Image deleted.");
    } catch (e) { onError(formatSupabaseError(e)); } finally { setImageBusy(false); }
  };

  const moveImage = async (imageId: string, dir: -1 | 1) => {
    if (!editing) return;
    const ordered = [...editing.product_images].sort((a,b)=>a.position-b.position);
    const idx = ordered.findIndex((i) => i.id === imageId);
    const next = idx + dir;
    if (idx < 0 || next < 0 || next >= ordered.length) return;
    const swapped = [...ordered];
    const [item] = swapped.splice(idx, 1);
    swapped.splice(next, 0, item);
    setImageBusy(true);
    try { await reorderProductImages(editing.id, swapped.map((i) => i.id)); await onChanged(lang === "ar" ? "تم تحديث ترتيب الصور." : "Image order updated."); }
    catch (e) { onError(formatSupabaseError(e)); } finally { setImageBusy(false); }
  };

  const saveAlt = async (imageId: string, alt_en: string, alt_ar: string) => {
    setImageBusy(true);
    try { await updateProductImage(imageId, { alt_en: alt_en.trim() || null, alt_ar: alt_ar.trim() || null }); await onChanged(lang === "ar" ? "تم حفظ النص البديل للصورة." : "Image alt text saved."); }
    catch (e) { onError(formatSupabaseError(e)); } finally { setImageBusy(false); }
  };

  const setColor = (idx: number, key: "en" | "ar" | "hex", value: string) => {
    setForm((f) => ({ ...f, colors: f.colors.map((c, i) => i === idx ? { ...c, [key]: value } : c) }));
  };
  const addColor = () => setForm((f) => ({ ...f, colors: [...f.colors, { en: "", ar: "", hex: "#C8A96A" }] }));
  const removeColor = (idx: number) => setForm((f) => ({ ...f, colors: f.colors.filter((_, i) => i !== idx) }));

  return (
    <div className="mt-6 grid gap-6">
      <form onSubmit={submit} className="rounded-3xl border border-line dark:border-[#2e2822] bg-white dark:bg-[#171412] p-5 soft-shadow grid gap-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <h2 className="font-display text-xl font-bold text-ink dark:text-[#f3ede3]">{editingId ? (lang === "ar" ? "تعديل المنتج" : "Edit Product") : (lang === "ar" ? "إضافة منتج جديد" : "Add Product")}</h2>
            <p className="text-xs text-mute dark:text-[#a89f92] mt-1">{lang === "ar" ? "املأ بيانات المنتج ثم اضغط حفظ. بعد إنشاء المنتج يمكنك رفع صوره." : "Fill in the product details, then save. After creation, you can upload images."}</p>
          </div>
          {editingId && <Btn type="button" onClick={reset}>{lang === "ar" ? "منتج جديد" : "New product"}</Btn>}
        </div>

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          <Field label={lang === "ar" ? "اسم المنتج (بالإنجليزية)" : "Name (English)"}><Input value={form.name_en} onChange={(e) => setForm({ ...form, name_en: e.target.value, slug: editingId ? form.slug : slugify(e.target.value) || form.slug })} required /></Field>
          <Field label={lang === "ar" ? "اسم المنتج (بالعربية)" : "Name (Arabic)"}><Input value={form.name_ar} onChange={(e) => setForm({ ...form, name_ar: e.target.value })} required /></Field>
          <Field label={lang === "ar" ? "الرابط المختصر (Slug)" : "Slug"} hint={lang === "ar" ? "يُستخدم في رابط المنتج." : "Used in the product URL."}><Input value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} required /></Field>
          <Field label={lang === "ar" ? "الفئة" : "Category"}>
            <Select value={form.category_id} onChange={(e) => setForm({ ...form, category_id: e.target.value })} required>
              <option value="">{lang === "ar" ? "اختر الفئة" : "Select category"}</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{lang === "ar" ? c.name_ar : c.name_en}</option>)}
            </Select>
          </Field>
          <Field label={lang === "ar" ? "السعر (جنيه)" : "Price (EGP)"}><Input type="number" min={0} step="0.01" value={form.price} onChange={(e) => setForm({ ...form, price: Number(e.target.value) })} required /></Field>
          <Field label={lang === "ar" ? "سعر العرض (اختياري)" : "Sale price (optional)"}><Input type="number" min={0} step="0.01" value={form.sale_price ?? ""} onChange={(e) => setForm({ ...form, sale_price: e.target.value === "" ? null : Number(e.target.value) })} /></Field>
          <Field label={lang === "ar" ? "المخزون" : "Stock"}><Input type="number" min={0} step="1" value={form.stock} onChange={(e) => setForm({ ...form, stock: Number(e.target.value) })} required /></Field>
          <Field label={lang === "ar" ? "ترتيب العرض" : "Sort order"}><Input type="number" min={0} step="1" value={form.sort_order} onChange={(e) => setForm({ ...form, sort_order: Number(e.target.value) })} /></Field>
          <Field label={lang === "ar" ? "التقييم (من 0 إلى 5)" : "Rating (0-5)"}><Input type="number" min={0} max={5} step="0.1" value={form.rating} onChange={(e) => setForm({ ...form, rating: Number(e.target.value) })} /></Field>
          <Field label={lang === "ar" ? "عدد المراجعات" : "Reviews count"}><Input type="number" min={0} step="1" value={form.reviews_count} onChange={(e) => setForm({ ...form, reviews_count: Number(e.target.value) })} /></Field>
          <Field label={lang === "ar" ? "المقاسات (افصل بينها بفاصلة)" : "Sizes (comma separated)"}><Input value={form.sizes.join(", ")} onChange={(e) => setForm({ ...form, sizes: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) })} placeholder={lang === "ar" ? "مثال: S, M, L" : "S, M, L"} /></Field>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <Field label={lang === "ar" ? "الوصف (بالإنجليزية)" : "Description (English)"}><TextArea rows={4} value={form.desc_en} onChange={(e) => setForm({ ...form, desc_en: e.target.value })} /></Field>
          <Field label={lang === "ar" ? "الوصف (بالعربية)" : "Description (Arabic)"}><TextArea rows={4} value={form.desc_ar} onChange={(e) => setForm({ ...form, desc_ar: e.target.value })} /></Field>
          <Field label={lang === "ar" ? "الخامة / القماش (بالإنجليزية)" : "Fabric (English)"}><Input value={form.fabric_en ?? ""} onChange={(e) => setForm({ ...form, fabric_en: e.target.value })} /></Field>
          <Field label={lang === "ar" ? "الخامة / القماش (بالعربية)" : "Fabric (Arabic)"}><Input value={form.fabric_ar ?? ""} onChange={(e) => setForm({ ...form, fabric_ar: e.target.value })} /></Field>
        </div>
        <Field label={lang === "ar" ? "المكونات / المواد" : "Ingredients / materials"}><TextArea rows={2} value={form.ingredients ?? ""} onChange={(e) => setForm({ ...form, ingredients: e.target.value })} /></Field>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="grid gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium text-ink dark:text-[#f3ede3]">{lang === "ar" ? "الألوان" : "Colors"}</span>
              <Btn type="button" onClick={addColor}>{lang === "ar" ? "+ إضافة لون" : "+ Add color"}</Btn>
            </div>
            {form.colors.length === 0 ? <p className="text-xs text-mute dark:text-[#a89f92]">{lang === "ar" ? "لا توجد ألوان مضافة." : "No colors added."}</p> : (
              <div className="grid gap-2">
                {form.colors.map((c, idx) => (
                  <div key={idx} className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_140px_auto] gap-2 items-center">
                    <Input value={c.en} onChange={(e) => setColor(idx, "en", e.target.value)} placeholder={lang === "ar" ? "الاسم بالإنجليزية" : "English name"} />
                    <Input value={c.ar} onChange={(e) => setColor(idx, "ar", e.target.value)} placeholder={lang === "ar" ? "الاسم بالعربية" : "Arabic name"} />
                    <div className="flex items-center gap-2">
                      <input type="color" value={/^#([0-9a-fA-F]{6})$/.test(c.hex) ? c.hex : "#C8A96A"} onChange={(e) => setColor(idx, "hex", e.target.value)} className="h-10 w-10 rounded border border-line dark:border-[#2e2822] bg-transparent" />
                      <Input value={c.hex} onChange={(e) => setColor(idx, "hex", e.target.value)} placeholder="#C8A96A" />
                    </div>
                    <Btn type="button" tone="danger" onClick={() => removeColor(idx)}>{lang === "ar" ? "حذف" : "Remove"}</Btn>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="grid gap-2 content-start">
            <span className="text-sm font-medium text-ink dark:text-[#f3ede3]">{lang === "ar" ? "الوسوم" : "Tags"}</span>
            <div className="flex flex-wrap gap-4 min-h-11 items-center">
              <Check label={lang === "ar" ? "جديد (new)" : "new"} checked={form.tags.includes("new")} onChange={(v) => setForm({ ...form, tags: v ? [...form.tags.filter(t=>t!=="new"), "new"] : form.tags.filter((t) => t !== "new") })} />
              <Check label={lang === "ar" ? "الأكثر مبيعًا (bestseller)" : "bestseller"} checked={form.tags.includes("bestseller")} onChange={(v) => setForm({ ...form, tags: v ? [...form.tags.filter(t=>t!=="bestseller"), "bestseller"] : form.tags.filter((t) => t !== "bestseller") })} />
            </div>
            <div className="flex flex-wrap gap-4 pt-2">
              <Check label={lang === "ar" ? "منشور (ظاهر في المتجر)" : "Published (visible in store)"} checked={form.active} onChange={(v) => setForm({ ...form, active: v })} />
              <Check label={lang === "ar" ? "منتج مميّز" : "Featured"} checked={form.featured} onChange={(v) => setForm({ ...form, featured: v })} />
              <Check label={lang === "ar" ? "الأكثر مبيعًا" : "Bestseller"} checked={form.bestseller} onChange={(v) => setForm({ ...form, bestseller: v })} />
            </div>
          </div>
        </div>

        <div className="flex gap-2 flex-wrap">
          <Btn type="submit" tone="primary" disabled={saving}>{saving ? "..." : (editingId ? (lang === "ar" ? "حفظ التعديلات" : "Save product") : (lang === "ar" ? "إضافة المنتج" : "Create product"))}</Btn>
          {editingId && <Btn type="button" onClick={reset}>{lang === "ar" ? "إلغاء" : "Cancel"}</Btn>}
        </div>
      </form>

      {editing && (
        <div className="rounded-3xl border border-line dark:border-[#2e2822] bg-white dark:bg-[#171412] p-5 soft-shadow">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div>
              <h3 className="font-display text-lg font-bold text-ink dark:text-[#f3ede3]">{lang === "ar" ? "صور المنتج" : "Product images"} <span className="text-sm font-normal text-mute dark:text-[#a89f92]">({editing.product_images.length})</span></h3>
              <p className="mt-1 text-xs text-mute dark:text-[#a89f92]">{lang === "ar" ? "الصيغ المسموحة: JPEG أو PNG أو WebP أو AVIF، بحد أقصى 5 ميجابايت لكل صورة. يتم الرفع إلى Supabase Storage." : "JPEG/PNG/WebP/AVIF, max 5MB each. Uploaded to Supabase Storage."}</p>
            </div>
            <label className={`inline-flex min-h-10 items-center justify-center rounded-full px-4 text-sm font-bold border border-line dark:border-[#2e2822] bg-white dark:bg-[#1c1815] text-ink dark:text-[#f3ede3] cursor-pointer ${imageBusy ? "opacity-60 pointer-events-none" : "hover:bg-sand dark:hover:bg-[#201a15]"}`}>
              {imageBusy ? "..." : (lang === "ar" ? "رفع صور" : "Upload images")}
              <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple className="hidden" onChange={(e) => { void uploadImages(e.target.files); e.currentTarget.value = ""; }} />
            </label>
          </div>
          {editing.product_images.length === 0 ? <p className="mt-4 text-sm text-mute dark:text-[#a89f92]">{lang === "ar" ? "لا توجد صور لهذا المنتج بعد." : "No images yet."}</p> : (
            <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {[...editing.product_images].sort((a,b)=>a.position-b.position).map((img, idx, arr) => (
                <ImageCard key={`${img.id}:${img.alt_en ?? ""}:${img.alt_ar ?? ""}`} img={img} idx={idx} total={arr.length} busy={imageBusy} lang={lang} onMove={moveImage} onDelete={removeImage} onReplace={replaceImage} onSaveAlt={saveAlt} />
              ))}
            </div>
          )}
        </div>
      )}

      <div className="rounded-3xl border border-line dark:border-[#2e2822] bg-white dark:bg-[#171412] p-5 soft-shadow">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between mb-4">
          <div>
            <h3 className="font-display text-lg font-bold text-ink dark:text-[#f3ede3]">{lang === "ar" ? "قائمة المنتجات" : "Products"} <span className="text-sm font-normal text-mute dark:text-[#a89f92]">({filtered.length})</span></h3>
            <p className="text-xs text-mute dark:text-[#a89f92] mt-1">{lang === "ar" ? "ابحث وفلتر وعدّل حالة المنتجات أو احذفها." : "Search, filter, edit, publish/unpublish, and delete."}</p>
          </div>
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4 w-full lg:max-w-4xl">
            <Input placeholder={lang === "ar" ? "ابحث بالاسم أو الرابط..." : "Search name or slug..."} value={query} onChange={(e) => { setQuery(e.target.value); setPage(1); }} />
            <Select value={categoryFilter} onChange={(e) => { setCategoryFilter(e.target.value); setPage(1); }}>
              <option value="all">{lang === "ar" ? "كل الفئات" : "All categories"}</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{lang === "ar" ? c.name_ar : c.name_en}</option>)}
            </Select>
            <Select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value as "all" | "active" | "inactive"); setPage(1); }}>
              <option value="all">{lang === "ar" ? "كل الحالات" : "All statuses"}</option>
              <option value="active">{lang === "ar" ? "منشور" : "Published"}</option>
              <option value="inactive">{lang === "ar" ? "مسودة" : "Draft"}</option>
            </Select>
            <Select value={sortBy} onChange={(e) => setSortBy(e.target.value as typeof sortBy)}>
              <option value="newest">{lang === "ar" ? "الأحدث" : "Newest"}</option>
              <option value="name">{lang === "ar" ? "الاسم" : "Name"}</option>
              <option value="price">{lang === "ar" ? "السعر" : "Price"}</option>
              <option value="stock">{lang === "ar" ? "المخزون" : "Stock"}</option>
              <option value="sort_order">{lang === "ar" ? "ترتيب العرض" : "Sort order"}</option>
            </Select>
          </div>
        </div>

        {filtered.length === 0 ? <p className="text-sm text-mute dark:text-[#a89f92]">{lang === "ar" ? "لا توجد منتجات مطابقة." : "No matching products."}</p> : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1100px] text-sm">
                <thead><tr className="text-start border-b border-line dark:border-[#2e2822] text-mute dark:text-[#a89f92]">
                  <th className="py-2 pe-3">{lang === "ar" ? "المنتج" : "Product"}</th>
                  <th className="py-2 pe-3">{lang === "ar" ? "الفئة" : "Category"}</th>
                  <th className="py-2 pe-3">{lang === "ar" ? "السعر" : "Price"}</th>
                  <th className="py-2 pe-3">{lang === "ar" ? "المخزون" : "Stock"}</th>
                  <th className="py-2 pe-3">{lang === "ar" ? "الحالة" : "Status"}</th>
                  <th className="py-2">{lang === "ar" ? "الإجراءات" : "Actions"}</th>
                </tr></thead>
                <tbody>
                  {paged.map((p) => {
                    const cat = categories.find((c) => c.id === p.category_id);
                    const low = p.stock > 0 && p.stock <= 5;
                    const out = p.stock <= 0;
                    return (
                      <tr key={p.id} className="border-b border-line/70 dark:border-[#2e2822]/70 align-top">
                        <td className="py-3 pe-3">
                          <div className="font-semibold text-ink dark:text-[#f3ede3]">{p.name_en}</div>
                          <div className="text-xs text-mute dark:text-[#a89f92]">{p.name_ar}</div>
                          <div className="text-xs text-mute dark:text-[#a89f92]">{p.slug}</div>
                        </td>
                        <td className="py-3 pe-3">{cat ? (lang === "ar" ? cat.name_ar : cat.name_en) : <span className="text-mute dark:text-[#a89f92]">—</span>}</td>
                        <td className="py-3 pe-3">
                          <div>{Number(p.price).toFixed(2)} {lang === "ar" ? "ج.م" : "EGP"}</div>
                          {p.sale_price != null && p.sale_price !== "" ? <div className="text-xs text-green-700 dark:text-green-400">{lang === "ar" ? "بعد الخصم:" : "Sale:"} {Number(p.sale_price).toFixed(2)}</div> : null}
                        </td>
                        <td className="py-3 pe-3">
                          <div className={out ? "text-red-600 dark:text-red-400 font-semibold" : low ? "text-amber-700 dark:text-amber-400 font-semibold" : ""}>{p.stock}</div>
                          {out ? <div className="text-xs text-red-600 dark:text-red-400">{lang === "ar" ? "نفد المخزون" : "Out of stock"}</div> : low ? <div className="text-xs text-amber-700 dark:text-amber-400">{lang === "ar" ? "مخزون منخفض" : "Low stock"}</div> : null}
                        </td>
                        <td className="py-3 pe-3">
                          <div className="flex flex-wrap gap-2 text-xs">
                            {p.active ? <span className="rounded-full bg-green-100 text-green-800 dark:bg-green-950/30 dark:text-green-300 px-2 py-0.5">{lang === "ar" ? "منشور" : "Published"}</span> : <span className="rounded-full bg-sand text-mute dark:bg-[#201a15] dark:text-[#a89f92] px-2 py-0.5">{lang === "ar" ? "مسودة" : "Draft"}</span>}
                            {p.featured && <span className="rounded-full bg-[#f6efe3] text-bronze dark:bg-[#2a2118] px-2 py-0.5">{lang === "ar" ? "مميّز" : "Featured"}</span>}
                            {p.bestseller && <span className="rounded-full bg-[#f6efe3] text-bronze dark:bg-[#2a2118] px-2 py-0.5">{lang === "ar" ? "الأكثر مبيعًا" : "Bestseller"}</span>}
                          </div>
                        </td>
                        <td className="py-3">
                          <div className="flex flex-wrap gap-2">
                            <Btn type="button" onClick={() => startEdit(p)}>{lang === "ar" ? "تعديل" : "Edit"}</Btn>
                            <Btn type="button" onClick={() => void toggle(p, { active: !p.active })}>{p.active ? (lang === "ar" ? "إلغاء النشر" : "Unpublish") : (lang === "ar" ? "نشر" : "Publish")}</Btn>
                            <Btn type="button" onClick={() => void toggle(p, { featured: !p.featured })}>{p.featured ? (lang === "ar" ? "إلغاء التمييز" : "Unfeature") : (lang === "ar" ? "تمييز كمميّز" : "Feature")}</Btn>
                            <Btn type="button" onClick={() => void toggle(p, { bestseller: !p.bestseller })}>{p.bestseller ? (lang === "ar" ? "إلغاء الأكثر مبيعًا" : "Unmark bestseller") : (lang === "ar" ? "تعيين كالأكثر مبيعًا" : "Bestseller")}</Btn>
                            <Btn type="button" tone="danger" onClick={() => void remove(p)}>{lang === "ar" ? "حذف" : "Delete"}</Btn>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="mt-4 flex items-center justify-between gap-3 flex-wrap text-sm">
              <div className="text-mute dark:text-[#a89f92]">{lang === "ar" ? `صفحة ${safePage} من ${totalPages}` : `Page ${safePage} of ${totalPages}`}</div>
              <div className="flex gap-2">
                <Btn type="button" disabled={safePage <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>{lang === "ar" ? "السابق" : "Previous"}</Btn>
                <Btn type="button" disabled={safePage >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>{lang === "ar" ? "التالي" : "Next"}</Btn>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function ImageCard({ img, idx, total, busy, lang, onMove, onDelete, onReplace, onSaveAlt }: { img: AdminProduct["product_images"][number]; idx: number; total: number; busy: boolean; lang: "en" | "ar"; onMove: (id: string, dir: -1 | 1) => Promise<void>; onDelete: (id: string) => Promise<void>; onReplace: (id: string, file: File | null) => Promise<void>; onSaveAlt: (id: string, en: string, ar: string) => Promise<void>; }) {
  const [altEn, setAltEn] = useState(img.alt_en ?? "");
  const [altAr, setAltAr] = useState(img.alt_ar ?? "");
  return (
    <div className="rounded-2xl border border-line dark:border-[#2e2822] overflow-hidden bg-cream dark:bg-[#141210]">
      <img src={img.url} alt={altEn || altAr || (lang === "ar" ? "صورة المنتج" : "Product image")} className="h-48 w-full object-cover bg-sand dark:bg-[#201a15]" loading="lazy" />
      <div className="p-3 grid gap-2">
        <div className="text-xs text-mute dark:text-[#a89f92]">{lang === "ar" ? `صورة ${idx + 1} من ${total}` : `Image ${idx + 1} of ${total}`}</div>
        <Input value={altEn} onChange={(e) => setAltEn(e.target.value)} placeholder={lang === "ar" ? "النص البديل (بالإنجليزية)" : "Alt text (English)"} />
        <Input value={altAr} onChange={(e) => setAltAr(e.target.value)} placeholder={lang === "ar" ? "النص البديل (بالعربية)" : "Alt text (Arabic)"} />
        <div className="flex flex-wrap gap-2">
          <Btn type="button" disabled={busy} onClick={() => void onSaveAlt(img.id, altEn, altAr)}>{lang === "ar" ? "حفظ النص البديل" : "Save alt text"}</Btn>
          <Btn type="button" disabled={busy || idx === 0} onClick={() => void onMove(img.id, -1)}>{lang === "ar" ? "لأعلى" : "Up"}</Btn>
          <Btn type="button" disabled={busy || idx === total - 1} onClick={() => void onMove(img.id, 1)}>{lang === "ar" ? "لأسفل" : "Down"}</Btn>
          <label className={`inline-flex min-h-10 items-center justify-center rounded-full px-4 text-sm font-bold border border-line dark:border-[#2e2822] bg-white dark:bg-[#1c1815] text-ink dark:text-[#f3ede3] cursor-pointer ${busy ? "opacity-60 pointer-events-none" : "hover:bg-sand dark:hover:bg-[#201a15]"}`}>
            {lang === "ar" ? "استبدال" : "Replace"}
            <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" className="hidden" onChange={(e) => { void onReplace(img.id, e.target.files?.[0] ?? null); e.currentTarget.value = ""; }} />
          </label>
          <Btn type="button" tone="danger" disabled={busy} onClick={() => void onDelete(img.id)}>{lang === "ar" ? "حذف" : "Delete"}</Btn>
        </div>
      </div>
    </div>
  );
}
