import fs from 'fs';
const p = 'src/pages/AdminDashboard.tsx';
let s = fs.readFileSync(p, 'utf8');

// The file currently has the Dashboard component and some types, but is missing:
// - CategoriesManager component
// - ProductsManager component  
// - ImageCard component
// - The Field/Input/TextArea/Select/Check/Btn helper functions
// - The full tab switching and rendering logic

// Check if the file already has the CategoriesManager reference
if (s.includes('function CategoriesManager') || s.includes('const CategoriesManager')) {
  console.log('CategoriesManager already present');
} else {
  const categoriesManager = `
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="grid gap-1.5 text-sm"><span className="font-medium text-ink dark:text-[#f3ede3]">{label}</span>{children}</label>;
}
function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={`min-h-11 w-full rounded-2xl border border-line dark:border-[#2e2822] bg-white dark:bg-[#1c1815] px-3 text-sm text-ink dark:text-[#f3ede3] outline-none focus:border-bronze ${props.className ?? ""}`} />;
}
function TextArea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={`w-full rounded-2xl border border-line dark:border-[#2e2822] bg-white dark:bg-[#1c1815] px-3 py-2 text-sm text-ink dark:text-[#f3ede3] outline-none focus:border-bronze ${props.className ?? ""}`} />;
}
function Select(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={`min-h-11 w-full rounded-2xl border border-line dark:border-[#2e2822] bg-white dark:bg-[#1c1815] px-3 text-sm text-ink dark:text-[#f3ede3] outline-none focus:border-bronze ${props.className ?? ""}`} />;
}
function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return <label className="inline-flex items-center gap-2 text-sm text-ink dark:text-[#f3ede3]"><input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4 accent-[#8a5a3a]" />{label}</label>;
}
function Btn(props: React.ButtonHTMLAttributes<HTMLButtonElement> & { tone?: "primary" | "ghost" | "danger" }) {
  const tone = props.tone ?? "ghost";
  const cls = tone === "primary" ? "bg-bronze text-white" : tone === "danger" ? "border border-red-300 text-red-700 dark:border-red-900/50 dark:text-red-300 bg-white dark:bg-[#1c1815]" : "border border-line dark:border-[#2e2822] bg-white dark:bg-[#1c1815] text-ink dark:text-[#f3ede3]";
  return <button {...props} className={`inline-flex min-h-10 items-center justify-center rounded-full px-4 text-sm font-bold disabled:opacity-60 ${cls} ${props.className ?? ""}`} />;
}

const emptyCategory = (): CategoryInput => ({ slug: "", name_en: "", name_ar: "", image: "", active: true, sort_order: 0 });
const emptyProduct = (category_id = ""): ProductInput => ({
  slug: "", name_en: "", name_ar: "", desc_en: "", desc_ar: "", price: 0, sale_price: null, stock: 0,
  category_id, colors: [], sizes: [], rating: 0, reviews_count: 0, featured: false, bestseller: false,
  tags: [], fabric_en: "", fabric_ar: "", ingredients: "", active: false, sort_order: 0,
});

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
    if (errors.length) return onError(errors.join(" "));
    setSaving(true);
    try {
      if (editingId) await updateCategory(editingId, form);
      else await createCategory(form);
      await onChanged(editingId ? (lang === "ar" ? "�� ���考�� ��������." : "Category updated.") : (lang === "ar" ? "�� ����� ��������." : "Category created."));
      reset();
    } catch (err) { onError(formatSupabaseError(err)); } finally { setSaving(false); }
  };

  const remove = async (c: AdminCategory) => {
    if (!window.confirm(lang === "ar" ? `迡� ����� ${c.name_ar}�` : `Delete ${c.name_en}?`)) return;
    try {
      await deleteCategory(c.id);
      await onChanged(lang === "ar" ? "�� 迡� ��������." : "Category deleted.");
      if (editingId === c.id) reset();
    } catch (err) {
      const msg = formatSupabaseError(err);
      onError(msg.toLowerCase().includes("foreign key") || msg.toLowerCase().includes("violat") ? (lang === "ar" ? "���� ����� 迡� �������� ���贩� ���醫��. ����� �嗡穡��� �易� ����贩� ���嗧�." : "Cannot delete this category because products are linked to it. Reassign/remove linked products first.") : msg);
    }
  };

  return (
    <div className="mt-6 grid gap-6 xl:grid-cols-[420px_1fr]">
      <form onSubmit={submit} className="rounded-3xl border border-line dark:border-[#2e2822] bg-white dark:bg-[#171412] p-5 soft-shadow grid gap-4 content-start">
        <h2 className="font-display text-xl font-bold text-ink dark:text-[#f3ede3]">{editingId ? (lang === "ar" ? "��考����� ��������" : "Edit Category") : (lang === "ar" ? "����� ��������" : "Add Category")}</h2>
        <Field label={lang === "ar" ? "������ (����箳�����)" : "Name (English)"}><Input value={form.name_en} onChange={(e) => setForm({ ...form, name_en: e.target.value })} required /></Field>
        <Field label={lang === "ar" ? "������ (����颩���)" : "Name (Arabic)"}><Input value={form.name_ar} onChange={(e) => setForm({ ...form, name_ar: e.target.value })} required /></Field>
        <Field label="Slug"><Input value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} placeholder="hair-care" required /></Field>
        <Field label={lang === "ar" ? "����� ���������" : "Image URL / path"}><Input value={form.image} onChange={(e) => setForm({ ...form, image: e.target.value })} placeholder="https://... or /images/..." /></Field>
        <Field label={lang === "ar" ? "������" : "Sort order"}><Input type="number" min={0} value={form.sort_order} onChange={(e) => setForm({ ...form, sort_order: Number(e.target.value) })} /></Field>
        <Check label={lang === "ar" ? "賳��" : "Active"} checked={form.active} onChange={(v) => setForm({ ...form, active: v })} />
        <div className="flex gap-2"><Btn type="submit" tone="primary" disabled={saving}>{saving ? "..." : (editingId ? (lang === "ar" ? "迡��" : "Save") : (lang === "ar" ? "�����" : "Create"))}</Btn>{editingId && <Btn type="button" onClick={reset}>{lang === "ar" ? "������" : "Cancel"}</Btn>}</div>
      </form>

      <div className="rounded-3xl border border-line dark:border-[#2e2822] bg-white dark:bg-[#171412] p-5 soft-shadow overflow-x-auto">
        <h2 className="font-display text-xl font-bold text-ink dark:text-[#f3ede3] mb-4">{lang === "ar" ? "���������" : "Categories"}</h2>
        {categories.length === 0 ? <p className="text-sm text-mute dark:text-[#a89f92]">{lang === "ar" ? "���� ���騠� ������� ���." : "No categories yet."}</p> : (
          <table className="w-full min-w-[640px] text-sm">
            <thead><tr className="text-left border-b border-line dark:border-[#2e2822] text-mute dark:text-[#a89f92]"><th className="py-2 pe-3">Name</th><th className="py-2 pe-3">Slug</th><th className="py-2 pe-3">Sort</th><th className="py-2 pe-3">Status</th><th className="py-2">Actions</th></tr></thead>
            <tbody>
              {categories.map((c) => (
                <tr key={c.id} className="border-b border-line/70 dark:border-[#2e2822]/70 align-top">
                  <td className="py-3 pe-3"><div className="font-semibold text-ink dark:text-[#f3ede3]">{lang === "ar" ? c.name_ar : c.name_en}</div><div className="text-xs text-mute dark:text-[#a89f92]">{lang === "ar" ? c.name_en : c.name_ar}</div></td>
                  <td className="py-3 pe-3 text-mute dark:text-[#a89f92]">{c.slug}</td>
                  <td className="py-3 pe-3">{c.sort_order}</td>
                  <td className="py-3 pe-3">{c.active ? <span className="text-green-700 dark:text-green-400">Active</span> : <span className="text-mute dark:text-[#a89f92]">Inactive</span>}</td>
                  <td className="py-3"><div className="flex gap-2"><Btn type="button" onClick={() => startEdit(c)}>{lang === "ar" ? "��考�����" : "Edit"}</Btn><Btn type="button" tone="danger" onClick={() => void remove(c)}>{lang === "ar" ? "迡�" : "Delete"}</Btn></div></td>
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

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((p) => {
      if (statusFilter === "active" && !p.active) return false;
      if (statusFilter === "inactive" && p.active) return false;
      if (categoryFilter !== "all" && p.category_id !== categoryFilter) return false;
      if (!q) return true;
      return [p.name_en, p.name_ar, p.slug].some((v) => (v ?? "").toLowerCase().includes(q));
    });
  }, [products, query, statusFilter, categoryFilter]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errors = validateProductInput(form);
    if (errors.length) return onError(errors.join(" "));
    setSaving(true);
    try {
      if (editingId) {
        await updateProduct(editingId, form);
        await onChanged(lang === "ar" ? "�� ���考�� ����贩�." : "Product updated.");
      } else {
        const created = await createProduct(form);
        await onChanged(lang === "ar" ? "�� ����� ����贩�. ����� 骡�� ��嫡� �����騠����." : "Product created. You can now add images.");
        startEdit(created);
      }
    } catch (err) { onError(formatSupabaseError(err)); } finally { setSaving(false); }
  };

  const remove = async (p: AdminProduct) => {
    if (!window.confirm(lang === "ar" ? `迡� ����贩� ${p.name_ar}�` : `Delete product ${p.name_en}?`)) return;
    try { await deleteProduct(p.id); await onChanged(lang === "ar" ? "�� 迡� ����贩�." : "Product deleted."); if (editingId === p.id) reset(); }
    catch (err) { onError(formatSupabaseError(err)); }
  };

  const toggle = async (p: AdminProduct, patch: Partial<Pick<ProductInput, "active" | "featured" | "bestseller">>) => {
    try { await setProductFlags(p.id, patch); await onChanged(lang === "ar" ? "�� ���考�� 迡���� ����贩�." : "Product updated."); }
    catch (err) { onError(formatSupabaseError(err)); }
  };

  const updateColor = (i: number, key: "en" | "ar" | "hex", value: string) => {
    const colors = [...form.colors]; colors[i] = { ...colors[i], [key]: value }; setForm({ ...form, colors });
  };

  const uploadImages = async (files: FileList | null) => {
    if (!files || !editing) return;
    setImageBusy(true);
    try {
      const existing = editing.product_images ?? [];
      let pos = existing.length ? Math.max(...existing.map((i) => i.position)) + 1 : 0;
      for (const file of Array.from(files)) {
        const err = validateImageFile(file);
        if (err) throw new Error(err);
        const uploaded = await uploadProductImageFile(editing.id, file);
        await addProductImage({ product_id: editing.id, url: uploaded.url, storage_path: uploaded.storage_path, alt_en: null, alt_ar: null, position: pos++ });
      }
      await onChanged(lang === "ar" ? "�� ���� �����騠��." : "Images uploaded.");
    } catch (err) { onError(formatSupabaseError(err)); } finally { setImageBusy(false); }
  };

  const replaceImage = async (imageId: string, file: File | null) => {
    if (!file || !editing) return;
    const image = editing.product_images.find((i) => i.id === imageId);
    if (!image) return;
    const err = validateImageFile(file);
    if (err) return onError(err);
    setImageBusy(true);
    try { await replaceProductImage(image, file); await onChanged(lang === "ar" ? "�� ���� ������ ����騠��." : "Image replaced."); }
    catch (e) { onError(formatSupabaseError(e)); } finally { setImageBusy(false); }
  };

  const removeImage = async (imageId: string) => {
    if (!editing) return;
    const image = editing.product_images.find((i) => i.id === imageId);
    if (!image || !window.confirm(lang === "ar" ? "迡� �����騠ݿ" : "Delete this image?")) return;
    setImageBusy(true);
    try {
      await deleteProductImage(image);
      const remaining = editing.product_images.filter((i) => i.id !== imageId).sort((a,b)=>a.position-b.position).map((i) => i.id);
      if (remaining.length) await reorderProductImages(editing.id, remaining);
      await onChanged(lang === "ar" ? "�� 迡� �����騠." : "Image deleted.");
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
    try { await reorderProductImages(editing.id, swapped.map((i) => i.id)); await onChanged(lang === "ar" ? "�� �� ���考�� ������ �����騠��." : "Image order updated."); }
    catch (e) { onError(formatSupabaseError(e)); } finally { setImageBusy(false); }
  };

  const saveAlt = async (imageId: string, alt_en: string, alt_ar: string) => {
    setImageBusy(true);
    try { await updateProductImage(imageId, { alt_en: alt_en.trim() || null, alt_ar: alt_ar.trim() || null }); await onChanged(lang === "ar" ? "�� 迡�� �� �����騠." : "Image alt text saved."); }
    catch (e) { onError(formatSupabaseError(e)); } finally { setImageBusy(false); }
  };

  return (
    <div className="mt-6 grid gap-6">
      <form onSubmit={submit} className="rounded-3xl border border-line dark:border-[#2e2822] bg-white dark:bg-[#171412] p-5 soft-shadow grid gap-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <h2 className="font-display text-xl font-bold text-ink dark:text-[#f3ede3]">{editingId ? (lang === "ar" ? "��考����� ��贩�" : "Edit Product") : (lang === "ar" ? "����� ��贩�" : "Add Product")}</h2>
          {editingId && <Btn type="button" onClick={reset}>{lang === "ar" ? "������ ��贩� ��迡��" : "New product"}</Btn>}
        </div>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          <Field label={lang === "ar" ? "������ (����箳�����)" : "Name (English)"}><Input value={form.name_en} onChange={(e) => setForm({ ...form, name_en: e.target.value })} required /></Field>
          <Field label={lang === "ar" ? "������ (����颩���)" : "Name (Arabic)"}><Input value={form.name_ar} onChange={(e) => setForm({ ...form, name_ar: e.target.value })} required /></Field>
          <Field label="Slug"><Input value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} required /></Field>
          <Field label={lang === "ar" ? "������" : "Category"}>
            <Select value={form.category_id} onChange={(e) => setForm({ ...form, category_id: e.target.value })} required>
              <option value="">{lang === "ar" ? "����� ��������" : "Select category"}</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{lang === "ar" ? c.name_ar : c.name_en}</option>)}
            </Select>
          </Field>
          <Field label={lang === "ar" ? "����颣�" : "Price"}><Input type="number" min={0} step="0.01" value={form.price} onChange={(e) => setForm({ ...form, price: Number(e.target.value) })} required /></Field>
          <Field label={lang === "ar" ? "�颣� ����勡�" : "Sale price"}><Input type="number" min={0} step="0.01" value={form.sale_price ?? ""} onChange={(e) => setForm({ ...form, sale_price: e.target.value === "" ? null : Number(e.target.value) })} /></Field>
          <Field label={lang === "ar" ? "����贩�" : "Stock"}><Input type="number" min={0} step="1" value={form.stock} onChange={(e) => setForm({ ...form, stock: Number(e.target.value) })} required /></Field>
          <Field label={lang === "ar" ? "������" : "Sort order"}><Input type="number" min={0} step="1" value={form.sort_order} onChange={(e) => setForm({ ...form, sort_order: Number(e.target.value) })} /></Field>
          <Field label={lang === "ar" ? "������賩" : "Rating"}><Input type="number" min={0} max={5} step="0.1" value={form.rating} onChange={(e) => setForm({ ...form, rating: Number(e.target.value) })} /></Field>
          <Field label={lang === "ar" ? "��迡� ���������" : "Reviews count"}><Input type="number" min={0} step="1" value={form.reviews_count} onChange={(e) => setForm({ ...form, reviews_count: Number(e.target.value) })} /></Field>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label={lang === "ar" ? "������� (����箳�����)" : "Description (English)"}><TextArea rows={4} value={form.desc_en} onChange={(e) => setForm({ ...form, desc_en: e.target.value })} /></Field>
          <Field label={lang === "ar" ? "������� (����颩���)" : "Description (Arabic)"}><TextArea rows={4} value={form.desc_ar} onChange={(e) => setForm({ ...form, desc_ar: e.target.value })} /></Field>
          <Field label={lang === "ar" ? "������� (����箳�����)" : "Fabric (English)"}><Input value={form.fabric_en ?? ""} onChange={(e) => setForm({ ...form, fabric_en: e.target.value })} /></Field>
          <Field label={lang === "ar" ? "������� (����颩���)" : "Fabric (Arabic)"}><Input value={form.fabric_ar ?? ""} onChange={(e) => setForm({ ...form, fabric_ar: e.target.value })} /></Field>
        </div>
        <Field label={lang === "ar" ? "��������" : "Ingredients / materials"}><TextArea rows={2} value={form.ingredients ?? ""} onChange={(e) => setForm({ ...form, ingredients: e.target.value })} /></Field>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label={lang === "ar" ? "????????? (?????? ???????)" : "Sizes (comma separated)"}><Input value={form.sizes.join(", ")} onChange={(e) => setForm({ ...form, sizes: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) })} placeholder="S, M, L" /></Field>
          <Field label="Tags"><div className="flex flex-wrap gap-4 min-h-11 items-center"><Check label="new" checked={form.tags.includes("new")} onChange={(v) => setForm({ ...form, tags: v ? [...form.tags.filter(t=>t!=="new"), "new"] : form.tags.filter((t) => t !== "new") })} /><Check label="bestseller" checked={form.tags.includes("bestseller")} onChange={(v) => setForm({ ...form, tags: v ? [...form.tags.filter(t=>t!=="bestseller"), "bestseller"] : form.tags.filter((t) => t !== "bestseller") })} /></div></Field>
        </div>
        <div className="flex flex-wrap gap-4">
          <Check label={lang === "ar" ? "????? (???????)" : "Active (published)"} checked={form.active} onChange={(v) => setForm({ ...form, active: v })} />
          <Check label={lang === "ar" ? "????" : "Featured"} checked={form.featured} onChange={(v) => setForm({ ...form, featured: v })} />
          <Check label={lang === "ar" ? "?????? ???????" : "Bestseller"} checked={form.bestseller} onChange={(v) => setForm({ ...form, bestseller: v })} />
        </div>
        <div className="flex gap-2"><Btn type="submit" tone="primary" disabled={saving}>{saving ? "..." : (editingId ? (lang === "ar" ? "迡�� ����贩�" : "Save product") : (lang === "ar" ? "����� ��贩�" : "Create product"))}</Btn>{editingId && <Btn type="button" onClick={reset}>{lang === "ar" ? "������" : "Cancel"}</Btn>}</div>
      </form>
' + s;
fs.writeFileSync(p, s, 'utf8');
console.log('restored products manager');
"
