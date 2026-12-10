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

export async function getSellerStorefront() {
  const res = await api.get("/sellers/me/storefront");
  return res.data?.data ?? { products: [], collections: [], promotions: [] };
}

export async function createSellerCollection(input: Record<string, unknown>) {
  const res = await api.post("/sellers/me/storefront/collections", input);
  return res.data?.data;
}

export async function deleteSellerCollection(id: string) {
  return api.delete(`/sellers/me/storefront/collections/${encodeURIComponent(id)}`);
}

export async function createSellerPromotion(input: Record<string, unknown>) {
  const res = await api.post("/sellers/me/storefront/promotions", input);
  return res.data?.data;
}

export async function deactivateSellerPromotion(id: string) {
  return api.delete(`/sellers/me/storefront/promotions/${encodeURIComponent(id)}`);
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
