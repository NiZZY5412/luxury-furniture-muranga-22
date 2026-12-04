import { supabase } from "../lib/supabase";

export const INVENTORY_MOVEMENT_TYPES = [
  "incoming",
  "sale",
  "reserved",
  "released",
  "damaged",
  "returned",
  "adjustment",
];

export async function getInventoryProducts() {
  const { data, error } = await supabase
    .from("products")
    .select("*")
    .order("name", { ascending: true });
  if (error) throw error;
  return data || [];
}

export async function getInventoryHistory(limit = 150) {
  const { data, error } = await supabase
    .from("inventory_movements")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return data || [];
}

export async function recordInventoryMovement({
  productId,
  type,
  quantity,
  stockDelta = 0,
  reservedDelta = 0,
  notes = "",
  orderId = null,
}) {
  const { data, error } = await supabase.rpc("record_inventory_movement", {
    p_product_id: productId,
    p_type: type,
    p_quantity: Number(quantity),
    p_stock_delta: Number(stockDelta),
    p_reserved_delta: Number(reservedDelta),
    p_notes: notes || null,
    p_order_id: orderId,
  });
  if (error) throw error;
  return data;
}

export async function saveInventorySettings(productId, settings) {
  const { data: current, error: readError } = await supabase
    .from("products")
    .select("*")
    .eq("id", productId)
    .single();
  if (readError) throw readError;

  const inventoryMode = settings.inventory_mode || "stocked";
  const nextStock = inventoryMode === "made_to_order" ? 0 : Math.max(0, Number(settings.stock_quantity) || 0);
  const nextReserved = inventoryMode === "made_to_order" ? 0 : Math.max(0, Number(settings.reserved_quantity) || 0);
  if (nextReserved > nextStock && inventoryMode === "stocked") {
    throw new Error("Reserved quantity cannot exceed stock quantity.");
  }

  const payload = {
    inventory_mode: inventoryMode,
    inventory_method: settings.inventory_method || "automatic",
    low_stock_threshold: Math.max(0, Number(settings.low_stock_threshold) || 0),
    damaged_quantity: Math.max(0, Number(settings.damaged_quantity) || 0),
    returned_quantity: Math.max(0, Number(settings.returned_quantity) || 0),
    cost_price:
      settings.cost_price === "" || settings.cost_price == null
        ? null
        : Math.max(0, Number(settings.cost_price) || 0),
    updated_at: new Date().toISOString(),
  };

  const { data, error } = await supabase
    .from("products")
    .update(payload)
    .eq("id", productId)
    .select("*")
    .single();
  if (error) throw error;
  const stockDelta = nextStock - (Number(current.stock_quantity) || 0);
  const reservedDelta = nextReserved - (Number(current.reserved_quantity) || 0);
  if (stockDelta || reservedDelta) {
    await recordInventoryMovement({
      productId,
      type: "adjustment",
      quantity: Math.max(Math.abs(stockDelta), Math.abs(reservedDelta)),
      stockDelta,
      reservedDelta,
      notes: "Manual inventory settings adjustment",
    });
    const { data: refreshed, error: refreshError } = await supabase.from("products").select("*").eq("id", productId).single();
    if (refreshError) throw refreshError;
    return refreshed;
  }
  return data;
}

export async function confirmOrderInventory(orderId) {
  const { data, error } = await supabase.rpc("confirm_order_inventory", {
    p_order_id: orderId,
  });
  if (error) throw error;
  return data;
}

export async function restoreOrderInventory(orderId) {
  const { data, error } = await supabase.rpc("restore_order_inventory", {
    p_order_id: orderId,
  });
  if (error) throw error;
  return data;
}

export function getInventoryMetrics(products) {
  return products.reduce(
    (metrics, product) => {
      const stock = Number(product.stock_quantity) || 0;
      const reserved = Number(product.reserved_quantity) || 0;
      const available = Math.max(0, stock - reserved);
      const isMadeToOrder = product.inventory_mode === "made_to_order";
      const low = !isMadeToOrder && available > 0 && available <= (Number(product.low_stock_threshold) || 0);
      const out = !isMadeToOrder && available <= 0;
      metrics.stockUnits += isMadeToOrder ? 0 : stock;
      metrics.reservedUnits += isMadeToOrder ? 0 : reserved;
      metrics.inventoryValue += isMadeToOrder ? 0 : stock * (Number(product.cost_price) || 0);
      metrics.lowStock += low ? 1 : 0;
      metrics.outOfStock += out ? 1 : 0;
      metrics.madeToOrder += isMadeToOrder ? 1 : 0;
      return metrics;
    },
    { stockUnits: 0, reservedUnits: 0, inventoryValue: 0, lowStock: 0, outOfStock: 0, madeToOrder: 0 },
  );
}
