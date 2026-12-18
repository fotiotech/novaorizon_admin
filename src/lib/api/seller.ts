import api from "@/lib/api";
import {
  getSelectedSellerStoreId,
  isPlatformStoreContext,
  PLATFORM_STORE_CONTEXT,
  SELLER_STORE_STORAGE_KEY,
  setPlatformStoreContext,
} from "@/lib/store-context";

export {
  getSelectedSellerStoreId,
  isPlatformStoreContext,
  PLATFORM_STORE_CONTEXT,
  SELLER_STORE_STORAGE_KEY,
  setPlatformStoreContext,
};

export interface SellerApplicationInput {
  businessName: string;
  legalName: string;
  email: string;
  phone: string;
  website?: string;
  registrationNumber?: string;
  pickupAddress: {
    street: string;
    city: string;
    region: string;
    country: string;
  };
  deliveryFee: number;
  freeDeliveryThreshold?: number | null;
  deliveryRegions: string[];
  estimatedDeliveryDays: number;
  deliveryInstructions?: string;
}

export function setSelectedSellerStoreId(storeId: string) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(SELLER_STORE_STORAGE_KEY, storeId);
}

export function clearSelectedSellerStoreId() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(SELLER_STORE_STORAGE_KEY);
}

export async function getMySellerStores() {
  const res = await api.get("/sellers/me/stores");
  return Array.isArray(res.data?.data) ? res.data.data : [];
}

export async function createMySellerStore(businessName: string) {
  const res = await api.post("/sellers/me/stores", { businessName });
  return res.data?.data;
}

export async function getMySeller(storeId?: string) {
  const res = await api.get("/sellers/me", { params: storeId ? { storeId } : undefined });
  return res.data?.data ?? null;
}

export async function applyAsSeller(input: SellerApplicationInput) {
  const storeId = getSelectedSellerStoreId();
  if (!storeId) throw new Error("Choose or create a store before completing its details.");
  const res = await api.patch(`/sellers/me/stores/${encodeURIComponent(storeId)}`, input);
  return res.data?.data;
}

export async function getSellerListings() {
  const res = await api.get("/sellers/me/listings");
  return res.data?.data ?? [];
}

/**
 * Seller storefront content uses the same shared collection/promotion routes as
 * the platform admin. \`lib/api.ts\` attaches x-seller-store-id for those paths, so
 * the API scopes every read and write to the selected store.
 */
export async function getSellerStorefront() {
  const [productsRes, collectionsRes, promotionsRes] = await Promise.all([
    api.get("/collections/available-items", {
      params: { targetType: "Product", all: 1 },
    }),
    api.get("/collections", { params: { targetType: "Product" } }),
    api.get("/promotions"),
  ]);
  const dataOrEmpty = (value: any) => (Array.isArray(value?.data?.data) ? value.data.data : []);
  return {
    products: dataOrEmpty(productsRes),
    collections: dataOrEmpty(collectionsRes),
    promotions: dataOrEmpty(promotionsRes),
  };
}

export async function createSellerCollection(input: Record<string, unknown>) {
  const inputAny = input as any;
  const res = await api.post("/collections", {
    name: inputAny.name,
    description: inputAny.description ?? "",
    targetType: "Product",
    type: "manual",
    status: "active",
    order: 0,
    items: Array.isArray(inputAny.productIds) ? inputAny.productIds : [],
  });
  return res.data?.data;
}

export async function deleteSellerCollection(id: string) {
  return api.delete(`/collections/${encodeURIComponent(id)}`);
}

export async function createSellerPromotion(input: Record<string, unknown>) {
  const inputAny = input as any;
  const calculationType =
    inputAny.calculationType === "fixed_amount" ? "fixed_amount" : "percentage";
  const res = await api.post("/promotions", {
    name: inputAny.name,
    description: inputAny.description ?? "",
    code: inputAny.code || undefined,
    calculationType,
    propertyValues:
      calculationType === "percentage"
        ? { percentage: Number(inputAny.value) }
        : { amount: Number(inputAny.value) },
    startDate: inputAny.startDate,
    endDate: inputAny.endDate,
    isActive: true,
    priority: 0,
    scope: {
      appliesTo: "selected",
      match: "all",
      rules: [],
      productIds: Array.isArray(inputAny.productIds) ? inputAny.productIds : [],
      categoryIds: [],
      brandIds: [],
      collectionIds: [],
      excludeProductIds: [],
    },
    customerEligibility: {
      allCustomers: true,
      customerGroupIds: [],
      minOrderAmount: 0,
    },
    usageLimits: { totalUses: null, perCustomer: null, perOrder: 1 },
    stackable: false,
    exclusiveWith: [],
  });
  return res.data?.data;
}

export async function deactivateSellerPromotion(id: string) {
  return api.patch(`/promotions/${encodeURIComponent(id)}`, { isActive: false });
}

export async function getSellerCarriers() {
  const res = await api.get("/sellers/me/carriers");
  return Array.isArray(res.data?.data) ? res.data.data : [];
}

export async function createSellerCarrier(input: Record<string, unknown>) {
  const res = await api.post("/sellers/me/carriers", input);
  return res.data?.data ?? null;
}

export async function updateSellerCarrier(id: string, input: Record<string, unknown>) {
  const res = await api.patch(`/sellers/me/carriers/${encodeURIComponent(id)}`, input);
  return res.data?.data ?? null;
}

export async function deleteSellerCarrier(id: string) {
  const res = await api.delete(`/sellers/me/carriers/${encodeURIComponent(id)}`);
  return res.data;
}

export async function lookupSellerBarcode(barcode: string, type?: string) {
  const res = await api.get(`/sellers/me/catalog/barcode/${encodeURIComponent(barcode)}`, {
    params: type ? { type } : undefined,
  });
  return res.data?.data;
}

export async function searchSellerCatalog(query: string) {
  const res = await api.get("/sellers/me/catalog/search", {
    params: { q: query.trim() },
  });
  return Array.isArray(res.data?.data) ? res.data.data : [];
}

export async function getSellerCatalogProduct(productId: string) {
  const res = await api.get(
    `/sellers/me/catalog/products/${encodeURIComponent(productId)}`,
  );
  return res.data?.data ?? null;
}

export async function getSellerCatalogSchema(categoryId: string) {
  const res = await api.get(`/sellers/me/catalog/schema/${encodeURIComponent(categoryId)}`);
  return res.data?.data ?? [];
}

/**
 * Seller-accessible related-product options for the shared product form.
 * Uses the same response shape as the admin picker (/products/picker) so
 * ManageRelatedProduct can render both roles identically.
 */
export async function getSellerRelatedProductOptions(
  params: { search?: string; limit?: number } = {},
) {
  const res = await api.get("/sellers/me/catalog/picker", {
    params: {
      search: params.search?.trim() || undefined,
      limit: params.limit ?? 500,
    },
  });
  const outer = res.data?.data;
  const rows = Array.isArray(outer)
    ? outer
    : Array.isArray(outer?.data)
      ? outer.data
      : [];
  return rows
    .map((row: any) => ({
      ...row,
      _id: String(row?._id ?? row?.id ?? ""),
      images: Array.isArray(row?.images)
        ? row.images.filter(Boolean)
        : row?.image
          ? [row.image]
          : [],
    }))
    .filter((row: any) => row._id);
}

export async function createSellerListing(input: Record<string, unknown>) {
  const res = await api.post("/sellers/me/listings", input);
  return res.data?.data;
}

export async function updateSellerListing(id: string, input: Record<string, unknown>) {
  const res = await api.patch(`/sellers/me/listings/${encodeURIComponent(id)}`, input);
  return res.data?.data;
}

export async function getSellerOrders() {
  const res = await api.get("/sellers/me/orders");
  return res.data?.data ?? [];
}

export async function getSellerPayoutDetails() {
  const res = await api.get("/sellers/me/payout-details");
  return res.data?.data ?? null;
}

export async function getSellerPayoutBatches() {
  const res = await api.get("/sellers/me/payout-batches");
  return res.data?.data ?? { batches: [] };
}

export async function updateSellerPayoutDetails(input: {
  beneficiaryName: string;
  phone: string;
  operator: "CM_MTNMOBILEMONEY" | "CM_ORANGEMONEY" | "CM_EUMM";
}) {
  const res = await api.patch("/sellers/me/payout-details", input);
  return res.data?.data;
}

export async function reconcileAdminSellerPayout(
  payoutId: string,
  status: "paid" | "failed",
  note: string,
) {
  const res = await api.patch(
    `/sellers/admin/payouts/${encodeURIComponent(payoutId)}/reconcile`,
    { status, note },
  );
  return res.data?.data ?? null;
}

export async function reconcileAdminSellerPayoutBatch(
  batchId: string,
  status: "paid" | "failed",
  note: string,
) {
  const res = await api.patch(
    `/sellers/admin/payout-batches/${encodeURIComponent(batchId)}/reconcile`,
    { status, note },
  );
  return res.data?.data ?? null;
}

export async function updateSellerOrder(orderNumber: string, input: Record<string, unknown>) {
  const res = await api.patch(
    `/sellers/me/orders/${encodeURIComponent(orderNumber)}/fulfillment`,
    input,
  );
  return res.data?.data;
}

export async function getSellerBrandRequests() {
  const res = await api.get("/sellers/me/brand-requests");
  return res.data?.data ?? [];
}

export async function requestSellerBrand(input: Record<string, unknown>) {
  const res = await api.post("/sellers/me/brand-requests", input);
  return res.data?.data;
}

export async function createSellerCatalogProduct(input: Record<string, unknown>) {
  const res = await api.post("/sellers/me/catalog-products", input);
  return res.data?.data;
}

export async function updateSellerCreatedProduct(productId: string, input: Record<string, unknown>) {
  const res = await api.patch(
    `/sellers/me/catalog-products/${encodeURIComponent(productId)}`,
    input,
  );
  return res.data?.data ?? null;
}

export async function getSellerProductEditRequest(productId: string) {
  const res = await api.get(`/sellers/me/catalog/products/${encodeURIComponent(productId)}/edit-request`);
  return res.data?.data ?? null;
}

export async function submitSellerProductEditRequest(productId: string, changes: Record<string, unknown>) {
  const res = await api.post(
    `/sellers/me/catalog/products/${encodeURIComponent(productId)}/edit-request`,
    { changes },
  );
  return res.data?.data ?? null;
}

export async function getSellerReviewQueues() {
  const brands = await api.get("/sellers/admin/brand-requests", {
    params: { status: "pending" },
  });
  return {
    "brand-requests": brands.data?.data ?? [],
  };
}

export async function getAdminSellerStores(params: { status?: string; search?: string } = {}) {
  const res = await api.get("/sellers/admin/stores", { params });
  return res.data?.data ?? [];
}

export async function createAdminSellerStore(input: { businessName: string }) {
  const res = await api.post("/sellers/admin/stores", { businessName: input.businessName.trim() });
  return res.data?.data ?? null;
}

export async function getAdminSellerStore(sellerId: string) {
  const res = await api.get(`/sellers/admin/stores/${encodeURIComponent(sellerId)}`);
  return res.data?.data ?? null;
}

export async function updateAdminSellerStore(sellerId: string, input: Record<string, unknown>) {
  const res = await api.patch(`/sellers/admin/stores/${encodeURIComponent(sellerId)}`, input);
  return res.data?.data ?? null;
}

export async function transferAdminSellerStoreOwner(sellerId: string, email: string) {
  const res = await api.patch(
    `/sellers/admin/stores/${encodeURIComponent(sellerId)}/owner`,
    { email: email.trim().toLowerCase() },
  );
  return res.data?.data ?? null;
}

export async function updateAdminSellerStatus(
  sellerId: string,
  status: "approved" | "suspended",
  note: string,
) {
  const res = await api.patch(
    `/sellers/admin/stores/${encodeURIComponent(sellerId)}/status`,
    { status, note },
  );
  return res.data?.data;
}

export async function cancelAdminSellerFulfillment(
  sellerId: string,
  orderNumber: string,
  note: string,
) {
  const res = await api.patch(
    `/sellers/admin/stores/${encodeURIComponent(sellerId)}/orders/${encodeURIComponent(orderNumber)}/cancel`,
    { note },
  );
  return res.data?.data;
}

export async function reviewSellerRequest(
  kind: "brand-requests",
  id: string,
  status: "approved" | "rejected",
  note = "",
) {
  const res = await api.patch(
    `/sellers/admin/${kind}/${encodeURIComponent(id)}/review`,
    { status, note },
  );
  return res.data?.data;
}
