// lib/api/inventory.ts
import api from "@/lib/api";

export type InventoryStockStatus = "in_stock" | "low_stock" | "out_of_stock";

export interface InventoryVariantRow {
  variantId: string;
  sku: string;
  label: string;
  quantity: number;
  reserved: number;
  available: number;
}

export interface InventoryListingVariantRow {
  variantId: string;
  sku: string;
  label: string;
  quantity: number;
  reserved: number;
  available: number;
  isActive: boolean;
}

export interface InventoryListingRow {
  listingId: string;
  sellerId: string;
  sellerName: string;
  sellerSku: string;
  isActive: boolean;
  hasVariants: boolean;
  quantity: number;
  reserved: number;
  available: number;
  variants: InventoryListingVariantRow[];
  updatedAt?: string;
}

export interface InventoryItem {
  _id: string;
  product_id: string;
  productName: string;
  sku: string;
  stockQuantity: number;
  availableQuantity: number;
  lowStockThreshold: number;
  stockStatus: InventoryStockStatus;
  lastUpdated: string;
  hasVariants: boolean;
  platformStock: number;
  platformAvailable: number;
  variants: InventoryVariantRow[];
  listings: InventoryListingRow[];
  listingCount: number;
  activeListingCount: number;
  listingStock: number;
  listingAvailable: number;
}

export interface InventoryStats {
  stats: Record<
    InventoryStockStatus,
    { count: number; totalStock: number; totalAvailable: number }
  >;
  lowStockAlerts: Array<{
    _id: string;
    name: string;
    sku: string;
    quantity: number;
    lowStockThreshold: number;
    stockStatus: InventoryStockStatus;
  }>;
}

export interface InventoryUpdatePayload {
  quantity?: number;
  lowStockThreshold?: number;
  variants?: Array<{ variantId: string; quantity: number }>;
  listings?: Array<{
    listingId: string;
    quantity?: number;
    variants?: Array<{ variantId: string; quantity: number }>;
  }>;
}

/** GET /api/inventory — admin only. */
export async function getInventory(): Promise<InventoryItem[]> {
  const res = await api.get<{ data: InventoryItem[] }>("/inventory");
  return Array.isArray(res.data?.data) ? res.data.data : [];
}

/** GET /api/inventory/stats — admin only. */
export async function getInventoryStats(): Promise<InventoryStats> {
  const res = await api.get<{ data: InventoryStats }>("/inventory/stats");
  return (
    res.data?.data ?? {
      stats: {
        in_stock: { count: 0, totalStock: 0, totalAvailable: 0 },
        low_stock: { count: 0, totalStock: 0, totalAvailable: 0 },
        out_of_stock: { count: 0, totalStock: 0, totalAvailable: 0 },
      },
      lowStockAlerts: [],
    }
  );
}

/** PATCH /api/inventory/:productId — platform, variant and offer stock. */
export async function updateInventory(
  productId: string,
  payload: InventoryUpdatePayload,
): Promise<{ success: boolean; error?: string; message?: string }> {
  try {
    const res = await api.patch<{ data?: { message?: string } }>(
      `/inventory/${encodeURIComponent(productId)}`,
      payload,
    );
    return { success: true, message: res.data?.data?.message ?? "Updated" };
  } catch (err: any) {
    const fieldErrors = err?.response?.data?.fieldErrors;
    let message =
      (typeof err?.response?.data?.error === "string" &&
        err.response.data.error) ||
      (typeof err?.response?.data?.message === "string" &&
        err.response.data.message) ||
      err?.message ||
      "Failed to update inventory.";
    if (fieldErrors && typeof fieldErrors === "object") {
      const first = Object.values(fieldErrors)
        .flat()
        .find((entry) => typeof entry === "string");
      if (first) message = String(first);
    }
    return { success: false, error: message };
  }
}
