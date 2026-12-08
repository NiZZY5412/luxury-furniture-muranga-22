import imageCompression from "browser-image-compression";
import { supabase } from "../lib/supabase";

const BUCKET = "furniture-images";
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

const PRODUCT_COLUMNS = "id, category_id, name, slug, sku, description, price, price_on_request, availability, status, is_featured, inventory_mode, inventory_method, stock_quantity, reserved_quantity, low_stock_threshold, damaged_quantity, returned_quantity, cost_price, created_by, created_at, updated_at";

async function optimizeImage(file) {
  if (!file?.type?.startsWith("image/")) {
    throw new Error("Invalid image file.");
  }

  return imageCompression(file, {
    maxSizeMB: 0.8,
    maxWidthOrHeight: 1600,
    useWebWorker: true,
    initialQuality: 0.82,
    fileType: "image/webp",
  });
}

export async function getProducts() {
  const result = await supabase.from("products").select(PRODUCT_COLUMNS).order("created_at", { ascending: false });
  if (!result.error) return result.data || [];
  const fallback = await listProducts();
  if (fallback.error) throw fallback.error;
  return fallback.data || [];
}

export async function getCategories() {
  const result = await supabase.from("categories").select("*").order("display_order", { ascending: true }).order("name", { ascending: true });
  if (!result.error) return result.data || [];
  throw result.error;
}

export async function getStorefrontCategories() {
  const categoryRows = await getCategories();
  return categoryRows.filter((category) => category.is_active !== false);
}

export async function getProductImages(productId) {
  const { data, error } = await supabase.from("product_images").select("id, product_id, storage_path, alt_text, sort_order").eq("product_id", productId).order("sort_order", { ascending: true });
  if (error) throw error;
  return Promise.all((data || []).map(async (row) => {
    const { data: signed } = await supabase.storage.from(BUCKET).createSignedUrl(row.storage_path, 3600);
    return { ...row, signedUrl: signed?.signedUrl || null };
  }));
}

export async function getProductImageMap(productIds) {
  if (!productIds.length) return {};
  const { data, error } = await supabase.from("product_images").select("id, product_id, storage_path, alt_text, sort_order").in("product_id", productIds).order("sort_order", { ascending: true });
  if (error) throw error;
  const paths = (data || []).map((row) => row.storage_path);
  const { data: signedRows } = paths.length ? await supabase.storage.from(BUCKET).createSignedUrls(paths, 3600) : { data: [] };
  const signed = Object.fromEntries((signedRows || []).map((row) => [row.path, row.signedUrl]));
  return (data || []).reduce((map, row) => { (map[row.product_id] ||= []).push({ ...row, signedUrl: signed[row.storage_path] || null }); return map; }, {});
}

export async function getStorefrontProducts() {
  const { data: productRows, error: productError } = await supabase
    .from("products")
    .select(PRODUCT_COLUMNS)
    .eq("status", "published")
    .order("created_at", { ascending: false });

  if (productError) throw productError;
  if (!productRows || productRows.length === 0) return [];

  const categoryRows = await getCategories();
  const categories = Object.fromEntries(categoryRows.filter((category) => category.is_active !== false).map((category) => [category.id, category]));
  const imageMap = await getProductImageMap(productRows.map((product) => product.id));

  return productRows.map((product) => {
    const category = categories[product.category_id];
    const images = (imageMap[product.id] || []).map((image) => image.signedUrl).filter(Boolean);
    return {
      ...product,
      category: category?.name || "Furniture",
      images,
      image: images[0] || null,
      available: product.availability !== "out_of_stock",
      published: true,
      featured: Boolean(product.is_featured),
    };
  });
}

export async function updateProductStatus(productId, status) {
  const { data, error } = await supabase.from("products").update({ status, updated_at: new Date().toISOString() }).eq("id", productId).select().single();
  if (error) throw error;
  return data;
}

export const emptyProduct = { name: "", sku: "", category: "", description: "", specifications: "", dimensions: "", material: "", colors: "", price: "", cost_price: "", inventory_mode: "stocked", inventory_method: "automatic", stock_quantity: 0, reserved_quantity: 0, low_stock_threshold: 0, damaged_quantity: 0, returned_quantity: 0, pricing_type: "contact", available: true, featured: false, published: false, archived: false, images: [] };

export const productImages = (product) => Array.isArray(product?.images) ? product.images : product?.image ? [product.image] : [];
export const listProducts = async () => supabase.from("products").select("*").order("created_at", { ascending: false });
export const getProduct = async (id) => supabase.from("products").select("*").eq("id", id).maybeSingle();
export async function deleteProduct(id) {
  const { data: images, error: readError } = await supabase.from("product_images").select("id, storage_path").eq("product_id", id);
  if (readError) throw readError;
  const paths = (images || []).map((image) => image.storage_path).filter(Boolean);
  if (paths.length) { const { error } = await supabase.storage.from(BUCKET).remove(paths); if (error) throw error; }
  const { error: imageError } = await supabase.from("product_images").delete().eq("product_id", id);
  if (imageError) throw imageError;
  return supabase.from("products").delete().eq("id", id);
}
export const updateProduct = async (id, payload) => supabase.from("products").update(payload).eq("id", id);
export const createProduct = async (payload) => supabase.from("products").insert(payload);
export const duplicateProduct = async (product) => { const { id, created_at, updated_at, ...copy } = product; return createProduct({ ...copy, name: `${product.name || "Product"} Copy`, sku: "", published: false, archived: false }); };

export async function saveProduct(product, files = [], id = null) {
  const name = String(product.name || "").trim();
  if (!name) throw new Error("Product name is required.");
  const priceOnRequest = Boolean(product.price_on_request ?? product.pricing_type !== "price");
  const price = priceOnRequest ? null : Number(product.price);
  if (!priceOnRequest && (!Number.isFinite(price) || price < 0)) throw new Error("Enter a valid non-negative KES price, or select Contact for Price.");
  const inventoryMode = product.inventory_mode || "stocked";
  const stockQuantity = Math.max(0, Number(product.stock_quantity) || 0);
  const reservedQuantity = Math.max(0, Number(product.reserved_quantity) || 0);
  if (inventoryMode === "stocked" && reservedQuantity > stockQuantity) throw new Error("Reserved quantity cannot exceed stock quantity.");
  const payload = { category_id: product.category_id || null, name, slug: String(product.slug || name).toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""), sku: product.sku?.trim() || null, description: product.description?.trim() || null, price, price_on_request: priceOnRequest, availability: product.availability || (product.available ? "in_stock" : "out_of_stock"), status: product.status || (product.published ? "published" : "draft"), is_featured: Boolean(product.is_featured ?? product.featured), inventory_mode: inventoryMode, inventory_method: product.inventory_method || "automatic", stock_quantity: inventoryMode === "made_to_order" ? 0 : stockQuantity, reserved_quantity: inventoryMode === "made_to_order" ? 0 : reservedQuantity, low_stock_threshold: Math.max(0, Number(product.low_stock_threshold) || 0), damaged_quantity: Math.max(0, Number(product.damaged_quantity) || 0), returned_quantity: Math.max(0, Number(product.returned_quantity) || 0), cost_price: product.cost_price === "" || product.cost_price == null ? null : Math.max(0, Number(product.cost_price) || 0), updated_at: new Date().toISOString() };
  let saved;
  const uploadedPaths = [];
  let insertedImagePaths = [];

  try {
    if (id) {
      const result = await supabase.from("products").update(payload).eq("id", id).select(PRODUCT_COLUMNS).single();
      if (result.error) throw result.error;
      saved = result.data;
    } else {
      const { data: authData } = await supabase.auth.getUser();
      if (!authData.user) throw new Error("Your administrator session has expired.");
      const result = await supabase.from("products").insert({ ...payload, created_by: authData.user.id }).select(PRODUCT_COLUMNS).single();
      if (result.error) throw result.error;
      saved = result.data;
    }

    if (files.length) {
      const optimizedFiles = await Promise.all(files.map(async (file) => {
        if (!["image/jpeg", "image/png", "image/webp", "image/avif"].includes(file.type)) {
          throw new Error(`${file.name}: use JPG, PNG, WEBP or AVIF.`);
        }
        if (file.size > MAX_IMAGE_BYTES) {
          throw new Error(`${file.name}: image exceeds the 10 MB limit.`);
        }
        return optimizeImage(file);
      }));

      const { data: existingImages, error: imageReadError } = await supabase
        .from("product_images")
        .select("sort_order")
        .eq("product_id", saved.id);
      if (imageReadError) throw imageReadError;
      const nextOrder = (existingImages || []).reduce(
        (highest, image) => Math.max(highest, Number(image.sort_order) || 0),
        -1,
      ) + 1;

      const uploadedRows = new Array(optimizedFiles.length);
      let nextIndex = 0;
      const worker = async () => {
        while (true) {
          const index = nextIndex;
          nextIndex += 1;
          if (index >= optimizedFiles.length) return;

          const path = `${saved.id}/${crypto.randomUUID()}.webp`;
          const { error } = await supabase.storage.from(BUCKET).upload(path, optimizedFiles[index], {
            cacheControl: "3600",
            upsert: false,
            contentType: "image/webp",
          });
          if (error) throw error;

          uploadedPaths.push(path);
          uploadedRows[index] = {
            product_id: saved.id,
            storage_path: path,
            alt_text: files[index].name.replace(/\.[^.]+$/, ""),
            sort_order: nextOrder + index,
          };
        }
      };

      const workerCount = Math.min(3, optimizedFiles.length);
      const workerResults = await Promise.allSettled(
        Array.from({ length: workerCount }, () => worker()),
      );
      const failedWorker = workerResults.find((result) => result.status === "rejected");
      if (failedWorker) throw failedWorker.reason;

      const inserted = await supabase.from("product_images").insert(uploadedRows);
      if (inserted.error) throw inserted.error;
      insertedImagePaths = uploadedPaths.slice();
    }

    return saved;
  } catch (error) {
    if (insertedImagePaths.length) {
      await supabase.from("product_images").delete().in("storage_path", insertedImagePaths);
    }
    if (uploadedPaths.length) {
      await supabase.storage.from(BUCKET).remove(uploadedPaths);
    }
    if (!id && saved?.id) {
      await supabase.from("products").delete().eq("id", saved.id);
    }
    throw error;
  }
}
