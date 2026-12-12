// lib/api/promotion.ts
import api from "@/lib/api";

/** Promotion option used for mutual exclusion pickers. */
export interface PromotionOption {
  value: string;
  label: string;
  sublabel?: string;
  badge?: string;
  inactive?: boolean;
}

export interface PromotionProductOption {
  value: string;
  label: string;
  sku?: string;
  price?: number;
  image?: string;
}

export interface PromotionEntityOption {
  value: string;
  label: string;
  sublabel?: string;
}

export interface PromotionOptions {
  customerGroups: { label: string; value: string }[];
  promotions: PromotionOption[];
  products: PromotionProductOption[];
  categories: PromotionEntityOption[];
  brands: PromotionEntityOption[];
  collections: { value: string; label: string }[];
  sellerWorkspace?: boolean;
}

export interface PromotionListResult {
  data: any[];
  total: number;
  limit: number;
  skip: number;
}

export async function getPromotionOptions(): Promise<PromotionOptions> {
  const res = await api.get<{ data: PromotionOptions }>("/promotions/options");
  const d = res.data?.data;
  return {
    customerGroups: Array.isArray(d?.customerGroups) ? d.customerGroups : [],
    promotions: Array.isArray(d?.promotions) ? d.promotions : [],
    products: Array.isArray(d?.products) ? d.products : [],
    categories: Array.isArray(d?.categories) ? d.categories : [],
    brands: Array.isArray(d?.brands) ? d.brands : [],
    collections: Array.isArray(d?.collections) ? d.collections : [],
    sellerWorkspace: d?.sellerWorkspace === true,
  };
}

export async function listPromotions(
  _filter: any = {},
  options: { limit?: number; skip?: number; sort?: any } = {},
): Promise<PromotionListResult> {
  const { limit = 20, skip = 0 } = options;
  const res = await api.get<{ data: PromotionListResult }>("/promotions", {
    params: { limit, skip },
  });
  const d = res.data?.data;
  return {
    data: Array.isArray(d?.data) ? d.data : [],
    total: d?.total ?? 0,
    limit: d?.limit ?? limit,
    skip: d?.skip ?? skip,
  };
}

export async function getPromotion(id: string): Promise<any> {
  const res = await api.get<{ data: any }>(`/promotions/${encodeURIComponent(id)}`);
  return res.data.data;
}

export async function createPromotion(data: any): Promise<any> {
  if (!data?.calculationType) throw new Error("Calculation type is required");
  const res = await api.post<{ success: boolean; data: any }>("/promotions", data);
  return res.data.data;
}

export async function updatePromotion(id: string, data: any): Promise<any> {
  const res = await api.patch<{ success: boolean; data: any }>(
    `/promotions/${encodeURIComponent(id)}`,
    data,
  );
  return res.data.data;
}

export async function deletePromotion(id: string): Promise<{ success: boolean }> {
  const res = await api.delete<{ success: boolean }>(`/promotions/${encodeURIComponent(id)}`);
  return res.data ?? { success: true };
}

export interface PromotionRulePreview {
  count: number;
  truncated: boolean;
  sample: { _id: string; name: string; price?: number; image?: string }[];
}

export async function previewPromotionRules(input: {
  rules: { field: string; operator: string; value?: any }[];
  match?: "all" | "any";
  promotion?: {
    name?: string;
    promotionType?: { calculationType?: string };
    propertyValues?: Record<string, any>;
  };
}): Promise<PromotionRulePreview> {
  const res = await api.post<{ data: PromotionRulePreview }>("/promotions/preview", input);
  return res.data.data;
}
