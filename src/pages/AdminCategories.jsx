import { useEffect, useState } from "react";
import { Archive, Edit3, ImagePlus, Plus, Save, Tags, Trash2, X } from "lucide-react";
import { supabase } from "../lib/supabase";
import "../styles/admin-categories.css";

const emptyCategory = { name: "", slug: "", description: "", image: "", display_order: 0, is_active: true };

const slugify = (value) => value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const categoryIdFromPath = () => {
  const parts = window.location.pathname.split("/").filter(Boolean);
  return parts[1] === "categories" && parts[2] && parts[2] !== "new" ? parts[2] : null;
};
const go = (path) => window.location.assign(path);

export default function AdminCategories() {
  const isEditor = window.location.pathname.endsWith("/new") || Boolean(categoryIdFromPath());
  return isEditor ? <CategoryEditor categoryId={categoryIdFromPath()} /> : <CategoryList />;
}

function CategoryList() {
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [newCategoryName, setNewCategoryName] = useState("");
  const [adding, setAdding] = useState(false);

  const loadCategories = async () => {
    setLoading(true); setError("");
    const { data, error: queryError } = await supabase.from("categories").select("*").order("display_order", { ascending: true }).order("name", { ascending: true });
    if (queryError) setError(queryError.message); else setCategories(data || []);
    setLoading(false);
  };

  useEffect(() => { loadCategories(); }, []);

  const addCategory = async (event) => {
    event.preventDefault();
    const name = newCategoryName.trim();
    if (!name) return;

    setAdding(true);
    setError("");
    const slug = slugify(name);
    const nextDisplayOrder = categories.reduce(
      (highest, category) => Math.max(highest, Number(category.display_order) || 0),
      0
    ) + 10;
    const { data, error: insertError } = await supabase
      .from("categories")
      .insert({ name, slug, display_order: nextDisplayOrder, is_active: true })
      .select("*")
      .single();

    if (insertError) {
      setError(insertError.message);
    } else {
      setCategories((current) => [...current, data].sort((a, b) =>
        (Number(a.display_order) || 0) - (Number(b.display_order) || 0) ||
        String(a.name).localeCompare(String(b.name))
      ));
      setNewCategoryName("");
    }
    setAdding(false);
  };

  const toggleActive = async (category) => {
    const { error: updateError } = await supabase.from("categories").update({ is_active: !category.is_active }).eq("id", category.id);
    if (updateError) setError(updateError.message); else setCategories((current) => current.map((item) => item.id === category.id ? { ...item, is_active: !category.is_active } : item));
  };

  const removeCategory = async (category) => {
    if (!window.confirm(`Delete ${category.name}? Products using this category may need to be updated.`)) return;
    const { error: deleteError } = await supabase.from("categories").delete().eq("id", category.id);
    if (deleteError) setError(deleteError.message); else setCategories((current) => current.filter((item) => item.id !== category.id));
  };

  return <div className="admin-category-page">
    <header className="admin-category-header"><div><a className="admin-category-back" href="/admin">Back to Dashboard</a><span className="admin-eyebrow">CATALOGUE STRUCTURE</span><h1>Categories</h1><p>Organise your furniture collection and control which categories appear in the storefront.</p></div><button className="admin-category-primary" onClick={() => go("/admin/categories/new")}><Plus size={17} /> Add Category</button></header>
    {error && <div className="admin-dashboard-error" role="alert">{error}</div>}
    <section className="admin-category-card"><div className="admin-category-card-head"><div><span className="admin-eyebrow">ACTIVE CATEGORIES</span><h2>{categories.length} categor{categories.length === 1 ? "y" : "ies"}</h2></div><span className="admin-category-hint">Active categories are available to the storefront.</span></div><form className="admin-category-quick-add" onSubmit={addCategory}><label htmlFor="new-category-name">Add a category</label><div><input id="new-category-name" value={newCategoryName} onChange={(event) => setNewCategoryName(event.target.value)} placeholder="e.g. Bookshelves" maxLength="80" required /><button className="admin-category-primary" disabled={adding}>{adding ? "Adding..." : <><Plus size={16} /> Add category</>}</button></div><small>The category slug is generated automatically. You can edit details after adding it.</small></form>{loading ? <div className="admin-category-empty">Loading categories...</div> : categories.length === 0 ? <div className="admin-category-empty"><Tags size={34} /><h3>No categories yet</h3><p>Add your first category to start organising the catalogue.</p><button className="admin-category-primary" onClick={() => go("/admin/categories/new")}><Plus size={16} /> Add Category</button></div> : <div className="admin-category-grid">{categories.map((category) => <article className={`admin-category-item ${category.is_active ? "" : "inactive"}`} key={category.id}><div className="admin-category-image">{category.image ? <img src={category.image} alt="" /> : <Tags size={27} />}</div><div className="admin-category-info"><div className="admin-category-title"><h3>{category.name}</h3><span className={`admin-category-status ${category.is_active ? "active" : "inactive"}`}>{category.is_active ? "Active" : "Inactive"}</span></div><p>{category.description || "No description added."}</p><small>Display order: {category.display_order ?? 0}</small></div><div className="admin-category-actions"><button onClick={() => go(`/admin/categories/${category.id}/edit`)} aria-label={`Edit ${category.name}`}><Edit3 size={15} /></button><button onClick={() => toggleActive(category)} aria-label={`${category.is_active ? "Deactivate" : "Activate"} ${category.name}`}><Archive size={15} /></button><button className="danger" onClick={() => removeCategory(category)} aria-label={`Delete ${category.name}`}><Trash2 size={15} /></button></div></article>)}</div>}</section>
  </div>;
}

function CategoryEditor({ categoryId }) {
  const [category, setCategory] = useState(emptyCategory);
  const [imageFile, setImageFile] = useState(null);
  const [loading, setLoading] = useState(Boolean(categoryId));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!categoryId) return;
    supabase.from("categories").select("*").eq("id", categoryId).maybeSingle().then(({ data, error: queryError }) => {
      if (queryError || !data) setError(queryError?.message || "Category not found."); else setCategory({ ...emptyCategory, ...data });
      setLoading(false);
    });
  }, [categoryId]);

  const update = (field, value) => setCategory((current) => ({ ...current, [field]: value }));
  const chooseImage = (event) => setImageFile(event.target.files?.[0] || null);

  const save = async (event) => {
    event.preventDefault(); setSaving(true); setError("");
    try {
      const slug = category.slug.trim() || slugify(category.name);
      if (!category.name.trim() || !slug) throw new Error("Category name is required.");
      let image = category.image || null;
      if (imageFile) {
        const path = `categories/${crypto.randomUUID()}-${imageFile.name.replace(/[^a-zA-Z0-9._-]/g, "-")}`;
        const { error: uploadError } = await supabase.storage.from("furniture-images").upload(path, imageFile, { upsert: false, contentType: imageFile.type });
        if (uploadError) throw uploadError;
        image = supabase.storage.from("furniture-images").getPublicUrl(path).data.publicUrl;
      }
      const payload = { name: category.name.trim(), slug, description: category.description.trim(), image, display_order: Number(category.display_order) || 0, is_active: category.is_active };
      const result = categoryId ? await supabase.from("categories").update(payload).eq("id", categoryId) : await supabase.from("categories").insert(payload);
      if (result.error) throw result.error;
      go("/admin/categories");
    } catch (saveError) { setError(saveError.message || "Unable to save category."); } finally { setSaving(false); }
  };

  if (loading) return <div className="admin-category-page"><div className="admin-category-empty">Loading category...</div></div>;
  return <div className="admin-category-page"><header className="admin-category-header"><div><button className="admin-category-back" onClick={() => go("/admin/categories")}>Back to Categories</button><span className="admin-eyebrow">CATALOGUE STRUCTURE</span><h1>{categoryId ? "Edit category" : "Add category"}</h1><p>Give customers a clear way to browse this part of your furniture collection.</p></div><button className="admin-category-secondary" onClick={() => go("/admin/categories")}>Cancel</button></header>{error && <div className="admin-dashboard-error" role="alert">{error}</div>}<form className="admin-category-form" onSubmit={save}><section className="admin-category-card"><span className="admin-eyebrow">CATEGORY DETAILS</span><h2>Category information</h2><div className="admin-category-form-grid"><label>Category name<input required value={category.name} onChange={(event) => update("name", event.target.value)} placeholder="e.g. Sofas and couches" /></label><label>Slug<input value={category.slug} onChange={(event) => update("slug", event.target.value)} placeholder="Generated from category name" /></label><label className="full">Description<textarea rows="5" value={category.description} onChange={(event) => update("description", event.target.value)} placeholder="Describe the furniture customers will find here." /></label><label>Display order<input type="number" min="0" step="1" value={category.display_order} onChange={(event) => update("display_order", event.target.value)} /></label><label className="admin-category-checkbox"><input type="checkbox" checked={category.is_active} onChange={(event) => update("is_active", event.target.checked)} /> Active on storefront</label></div></section><section className="admin-category-card"><div className="admin-category-card-head"><div><span className="admin-eyebrow">CATEGORY PHOTOGRAPH</span><h2>Cover image</h2></div><label className="admin-category-upload"><ImagePlus size={16} /> Choose image<input type="file" accept="image/jpeg,image/png,image/webp" onChange={chooseImage} /></label></div>{category.image || imageFile ? <div className="admin-category-preview"><img src={imageFile ? URL.createObjectURL(imageFile) : category.image} alt="Category preview" /><div>{imageFile?.name || "Current category image"}{category.image && <button type="button" onClick={() => update("image", "")}><X size={14} /> Remove</button>}</div></div> : <div className="admin-category-upload-empty"><ImagePlus size={27} /><p>Upload a JPEG, PNG or WebP photograph for this category.</p></div>}</section><div className="admin-category-save"><button className="admin-category-primary" disabled={saving}><Save size={16} /> {saving ? "Saving..." : categoryId ? "Save changes" : "Create category"}</button></div></form></div>;
}

