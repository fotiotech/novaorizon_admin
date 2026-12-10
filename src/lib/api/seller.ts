import api from "@/lib/api";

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

export const SELLER_STORE_STORAGE_KEY = "novaorizon.activeSellerStoreId";

export function setSelectedSellerStoreId(storeId: string) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(SELLER_STORE_STORAGE_KEY, storeId);
}

export function clearSelectedSellerStoreId() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(SELLER_STORE_STORAGE_KEY);
}

export function getSelectedSellerStoreId(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(SELLER_STORE_STORAGE_KEY);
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

export async function lookupSellerBarcode(barcode: string, type?: string) {
  const res = await api.get(`/sellers/me/catalog/barcode/${encodeURIComponent(barcode)}`, {
    params: type ? { type } : undefined,
  });
  return res.data?.data;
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

export async function getAdminSellerStore(sellerId: string) {
  const res = await api.get(`/sellers/admin/stores/${encodeURIComponent(sellerId)}`);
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
