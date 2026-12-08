import { useEffect, useMemo, useState } from "react";
import { Archive, Copy, Edit3, ImagePlus, MoreHorizontal, Package, Plus, Search, Trash2, Upload, X } from "lucide-react";
import { productCategories } from "../data/products";
import { supabase } from "../lib/supabase";
import "../styles/admin-products.css";

const emptyProduct = {
  name: "", sku: "", category: "", description: "", specifications: "", dimensions: "", material: "", colors: "",
  price: "", cost_price: "", pricing_type: "contact", available: true, featured: false, published: false, archived: false, images: [],
};

const priceModes = [
  ["price", "Set actual price"],
  ["contact", "Contact for Price"],
  ["quote", "Request a Quote"],
];

function productIdFromPath() {
  const parts = window.location.pathname.split("/").filter(Boolean);
  return parts[1] === "products" && parts[2] && parts[2] !== "new" ? parts[2] : null;
}

function imagesOf(product) {
  if (Array.isArray(product.images)) return product.images;
  return product.image ? [product.image] : [];
}

function displayPrice(product) {
  if (product.pricing_type === "quote") return "Request a Quote";
  if (product.pricing_type !== "price" || product.price === null || product.price === undefined || product.price === "") return "Contact for Price";
  return `KSh ${Number(product.price).toLocaleString("en-KE")}`;
}

function go(path) { window.location.assign(path); }

export default function AdminProducts() {
  const isEditor = window.location.pathname.endsWith("/new") || Boolean(productIdFromPath());
  return isEditor ? <ProductEditor productId={productIdFromPath()} /> : <ProductList />;
}

function ProductList() {
  const [products, setProducts] = useState([]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [availability, setAvailability] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [menu, setMenu] = useState(null);

  const loadProducts = async () => {
    setLoading(true); setError("");
    const { data, error: queryError } = await supabase.from("products").select("*").order("created_at", { ascending: false });
    if (queryError) setError(queryError.message); else setProducts(data || []);
    setLoading(false);
  };

  useEffect(() => { loadProducts(); }, []);

  const categories = useMemo(() => [...new Set([...productCategories, ...products.map((item) => item.category).filter(Boolean)])], [products]);
  const filtered = useMemo(() => products.filter((product) => {
    const query = search.toLowerCase().trim();
    const matchesSearch = !query || [product.name, product.sku, product.category].filter(Boolean).some((value) => String(value).toLowerCase().includes(query));
    const matchesCategory = category === "all" || product.category === category;
    const matchesAvailability = availability === "all" || (availability === "available" ? product.available === true : product.available !== true);
    return matchesSearch && matchesCategory && matchesAvailability;
  }), [products, search, category, availability]);

  const removeProduct = async (product) => {
    if (!window.confirm(`Delete ${product.name || "this product"}? This cannot be undone.`)) return;
    const { error: deleteError } = await supabase.from("products").delete().eq("id", product.id);
    if (deleteError) setError(deleteError.message); else setProducts((current) => current.filter((item) => item.id !== product.id));
    setMenu(null);
  };

  const duplicateProduct = async (product) => {
    const { id, created_at, updated_at, ...copy } = product;
    const payload = { ...copy, name: `${product.name || "Product"} Copy`, sku: "", published: false, archived: false };
    const { error: duplicateError } = await supabase.from("products").insert(payload);
    if (duplicateError) setError(duplicateError.message); else await loadProducts();
    setMenu(null);
  };

  const toggleProduct = async (product, field) => {
    const { error: updateError } = await supabase.from("products").update({ [field]: !product[field] }).eq("id", product.id);
    if (updateError) setError(updateError.message); else setProducts((current) => current.map((item) => item.id === product.id ? { ...item, [field]: !product[field] } : item));
    setMenu(null);
  };

  return <div className="admin-product-page">
    <header className="admin-product-header"><div><span className="admin-eyebrow">CATALOGUE MANAGEMENT</span><h1>Products</h1><p>Add, edit and publish your furniture catalogue from one place.</p></div><button className="admin-product-primary" onClick={() => go("/admin/products/new")}><Plus size={17} /> Add Product</button></header>
    <div className="admin-product-toolbar"><label className="admin-product-search"><Search size={16} /><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by name or SKU..." /></label><select value={category} onChange={(event) => setCategory(event.target.value)} aria-label="Filter by category"><option value="all">All categories</option>{categories.map((item) => <option value={item} key={item}>{item}</option>)}</select><select value={availability} onChange={(event) => setAvailability(event.target.value)} aria-label="Filter by availability"><option value="all">All availability</option><option value="available">Available</option><option value="unavailable">Unavailable</option></select></div>
    {error && <div className="admin-dashboard-error" role="alert">{error}</div>}
    <section className="admin-product-table-card"><div className="admin-table-summary"><strong>{filtered.length}</strong> product{filtered.length === 1 ? "" : "s"} shown</div>{loading ? <div className="admin-product-empty">Loading catalogue...</div> : filtered.length === 0 ? <div className="admin-product-empty"><Package size={35} /><h2>No products yet</h2><p>Products created here will appear in your storefront catalogue.</p><button className="admin-product-primary" onClick={() => go("/admin/products/new")}><Plus size={17} /> Add the first product</button></div> : <div className="admin-product-table-wrap"><table className="admin-product-table"><thead><tr><th>Product</th><th>SKU</th><th>Category</th><th>Price</th><th>Status</th><th aria-label="Actions" /></tr></thead><tbody>{filtered.map((product) => <tr key={product.id}><td><div className="admin-product-name"><div className="admin-product-thumb">{imagesOf(product)[0] ? <img src={imagesOf(product)[0]} alt="" /> : <ImagePlus size={17} />}</div><strong>{product.name || "Untitled product"}</strong></div></td><td>{product.sku || "—"}</td><td>{product.category || "—"}</td><td>{displayPrice(product)}</td><td><span className={`admin-status-pill ${product.archived ? "archived" : product.published ? "published" : "draft"}`}>{product.archived ? "Archived" : product.published ? "Published" : "Draft"}</span></td><td><div className="admin-row-actions"><button onClick={() => go(`/admin/products/${product.id}/edit`)} aria-label={`Edit ${product.name}`}><Edit3 size={16} /></button><button onClick={() => setMenu(menu === product.id ? null : product.id)} aria-label="More actions"><MoreHorizontal size={17} /></button>{menu === product.id && <div className="admin-action-menu"><button onClick={() => duplicateProduct(product)}><Copy size={14} /> Duplicate</button><button onClick={() => toggleProduct(product, "published")}><Upload size={14} /> {product.published ? "Unpublish" : "Publish"}</button><button onClick={() => toggleProduct(product, "archived")}><Archive size={14} /> {product.archived ? "Restore" : "Archive"}</button><button className="danger" onClick={() => removeProduct(product)}><Trash2 size={14} /> Delete</button></div>}</div></td></tr>)}</tbody></table></div>}</section>
  </div>;
}

function ProductEditor({ productId }) {
  const [product, setProduct] = useState(emptyProduct);
  const [loading, setLoading] = useState(Boolean(productId));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [files, setFiles] = useState([]);

  useEffect(() => {
    if (!productId) return;
    supabase.from("products").select("*").eq("id", productId).maybeSingle().then(({ data, error: queryError }) => {
      if (queryError || !data) setError(queryError?.message || "Product not found."); else setProduct({ ...emptyProduct, ...data, images: imagesOf(data), price: data.price ?? "" });
      setLoading(false);
    });
  }, [productId]);

  const update = (field, value) => setProduct((current) => ({ ...current, [field]: value }));
  const handleFiles = (event) => setFiles((current) => [...current, ...Array.from(event.target.files || []).filter((file) => ["image/jpeg", "image/png", "image/webp"].includes(file.type))]);
  const removeImage = (index) => update("images", product.images.filter((_, imageIndex) => imageIndex !== index));
  const moveImage = (index, direction) => { const next = [...product.images]; const target = index + direction; if (target < 0 || target >= next.length) return; [next[index], next[target]] = [next[target], next[index]]; update("images", next); };

  const uploadFiles = async () => {
    const uploaded = [];
    for (const file of files) {
      const path = `${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "-")}`;
      const { error: uploadError } = await supabase.storage.from("furniture-images").upload(path, file, { upsert: false, contentType: file.type });
      if (uploadError) throw uploadError;
      const { data } = supabase.storage.from("furniture-images").getPublicUrl(path);
      uploaded.push(data.publicUrl);
    }
    return uploaded;
  };

  const save = async (event) => {
    event.preventDefault(); setSaving(true); setError("");
    try {
      const uploaded = await uploadFiles();
      const images = [...product.images, ...uploaded];
      const payload = { ...product, images, image: images[0] || null, price: product.pricing_type === "price" && product.price !== "" ? Number(product.price) : null, cost_price: product.cost_price !== "" ? Number(product.cost_price) : null };
      delete payload.id; delete payload.created_at; delete payload.updated_at;
      const result = productId ? await supabase.from("products").update(payload).eq("id", productId) : await supabase.from("products").insert(payload);
      if (result.error) throw result.error;
      go("/admin/products");
    } catch (saveError) { setError(saveError.message || "Unable to save product."); } finally { setSaving(false); }
  };

  if (loading) return <div className="admin-product-page"><div className="admin-product-empty">Loading product...</div></div>;
  return <div className="admin-product-page"><header className="admin-product-header"><div><button className="admin-back-button" onClick={() => go("/admin/products")}>← Products</button><span className="admin-eyebrow">CATALOGUE MANAGEMENT</span><h1>{productId ? "Edit product" : "Add product"}</h1><p>Use confirmed information only. You can publish this product when all details are ready.</p></div><button className="admin-product-secondary" onClick={() => go("/admin/products")}>Cancel</button></header>{error && <div className="admin-dashboard-error" role="alert">{error}</div>}<form className="admin-product-form" onSubmit={save}><section className="admin-form-card"><div className="admin-form-card-heading"><div><span className="admin-eyebrow">CORE INFORMATION</span><h2>Product details</h2></div></div><div className="admin-form-grid"><label>Product name<input required value={product.name} onChange={(event) => update("name", event.target.value)} /></label><label>SKU<input value={product.sku} onChange={(event) => update("sku", event.target.value)} placeholder="Optional until assigned" /></label><label>Furniture category<input list="admin-categories" required value={product.category} onChange={(event) => update("category", event.target.value)} /><datalist id="admin-categories">{productCategories.map((item) => <option value={item} key={item} />)}</datalist></label><label>Dimensions<input value={product.dimensions} onChange={(event) => update("dimensions", event.target.value)} /></label><label className="full">Description<textarea rows="4" value={product.description} onChange={(event) => update("description", event.target.value)} /></label><label className="full">Detailed specifications<textarea rows="4" value={product.specifications} onChange={(event) => update("specifications", event.target.value)} /></label><label>Materials and finishes<input value={product.material} onChange={(event) => update("material", event.target.value)} /></label><label>Colour options<input value={product.colors} onChange={(event) => update("colors", event.target.value)} placeholder="Separate colours with commas" /></label></div></section><section className="admin-form-card"><div className="admin-form-card-heading"><div><span className="admin-eyebrow">PRICING</span><h2>How should customers enquire?</h2></div></div><div className="admin-price-options">{priceModes.map(([value, label]) => <label key={value} className={product.pricing_type === value ? "selected" : ""}><input type="radio" name="pricing_type" checked={product.pricing_type === value} onChange={() => update("pricing_type", value)} />{label}</label>)}</div>{product.pricing_type === "price" && <label className="admin-price-input">Confirmed price in KES<input type="number" min="0" step="1" required value={product.price} onChange={(event) => update("price", event.target.value)} /></label>}<p className="admin-form-note">No price is created automatically. Contact and quote modes store no amount until you enter a confirmed price.</p></section><section className="admin-form-card"><div className="admin-form-card-heading"><div><span className="admin-eyebrow">PRODUCT PHOTOGRAPHS</span><h2>Images</h2></div><label className="admin-upload-button"><ImagePlus size={16} /> Add images<input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={handleFiles} /></label></div><div className="admin-image-grid">{product.images.map((image, index) => <div className="admin-image-item" key={`${image}-${index}`}><img src={image} alt={`${product.name} view ${index + 1}`} /><span>{index === 0 ? "Main image" : `Image ${index + 1}`}</span><div><button type="button" onClick={() => moveImage(index, -1)} disabled={index === 0}>←</button><button type="button" onClick={() => moveImage(index, 1)} disabled={index === product.images.length - 1}>→</button><button type="button" onClick={() => removeImage(index)} aria-label="Remove image"><X size={13} /></button></div></div>)}{files.map((file) => <div className="admin-image-item preview" key={file.name}><img src={URL.createObjectURL(file)} alt="Preview" /><span>New upload</span></div>)}{product.images.length === 0 && files.length === 0 && <div className="admin-upload-empty"><ImagePlus size={25} /><p>Upload JPEG, PNG or WebP product photographs.</p></div>}</div></section><section className="admin-form-card admin-publish-card"><label className="admin-checkbox"><input type="checkbox" checked={product.available} onChange={(event) => update("available", event.target.checked)} /> Available for purchase</label><label className="admin-checkbox"><input type="checkbox" checked={product.featured} onChange={(event) => update("featured", event.target.checked)} /> Featured product</label><label className="admin-checkbox"><input type="checkbox" checked={product.published} onChange={(event) => update("published", event.target.checked)} /> Publish on storefront</label><button className="admin-product-primary" disabled={saving}>{saving ? "Saving..." : productId ? "Save changes" : "Save product"}</button></section></form></div>;
}
