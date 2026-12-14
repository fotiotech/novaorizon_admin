// lib/api/meta-tag.ts
import api from "@/lib/api";
import { isAxiosError } from "axios";

/** Admin per-URL meta tags — /api/meta-tags. */

export interface ApiMetaTag {
  _id: string;
  url: string;
  title: string;
  description: string;
  keywords?: string[];
  canonicalUrl?: string | null;
  ogTitle?: string | null;
  ogDescription?: string | null;
  ogImage?: string | null;
  ogType?: string;
  twitterCard?: string;
  robots?: string;
  priority?: number;
  changeFrequency?: string;
  isActive?: boolean;
  lastModified?: string | null;
  createdAt?: string | null;
}

export interface MetaTagListResult {
  success: boolean;
  metaTags: ApiMetaTag[];
  total: number;
  page: number;
  error?: string;
}

export interface MetaTagActionResult {
  success: boolean;
  metaTag?: ApiMetaTag;
  error?: string;
}

export type MetaTagInput = Partial<
  Omit<ApiMetaTag, "_id" | "createdAt" | "lastModified">
> & { url: string; title: string; description: string };

function errorMessage(err: unknown, fallback: string): string {
  if (isAxiosError(err)) {
    const data = err.response?.data as
      | { error?: string; message?: string; errors?: Record<string, string[]> }
      | undefined;
    if (data?.errors) {
      const flat = Object.entries(data.errors)
        .flatMap(([field, messages]) =>
          Array.isArray(messages) ? messages.map((m) => `${field}: ${m}`) : [],
        )
        .join("; ");
      if (flat) return flat;
    }
    return data?.error || data?.message || err.message || fallback;
  }
  return err instanceof Error ? err.message : fallback;
}

export async function listMetaTags(
  options: { page?: number; limit?: number; search?: string } = {},
): Promise<MetaTagListResult> {
  const { page = 1, limit = 20, search } = options;
  try {
    const res = await api.get<{
      data: { data?: ApiMetaTag[]; total?: number; page?: number };
    }>("/meta-tags", { params: { page, limit, search: search?.trim() || undefined } });
    const data = res.data?.data;
    return {
      success: true,
      metaTags: data?.data ?? [],
      total: data?.total ?? 0,
      page: data?.page ?? page,
    };
  } catch (err) {
    return { success: false, metaTags: [], total: 0, page, error: errorMessage(err, "Unable to load meta tags.") };
  }
}

export async function createMetaTag(input: MetaTagInput): Promise<MetaTagActionResult> {
  try {
    const res = await api.post<{ success: boolean; data: ApiMetaTag }>("/meta-tags", input);
    return { success: true, metaTag: res.data.data };
  } catch (err) {
    return { success: false, error: errorMessage(err, "Unable to create the meta tag.") };
  }
}

export async function updateMetaTag(
  id: string,
  input: Partial<MetaTagInput>,
): Promise<MetaTagActionResult> {
  try {
    const res = await api.patch<{ success: boolean; data: ApiMetaTag }>(
      `/meta-tags/${encodeURIComponent(id)}`,
      input,
    );
    return { success: true, metaTag: res.data.data };
  } catch (err) {
    return { success: false, error: errorMessage(err, "Unable to update the meta tag.") };
  }
}

export async function toggleMetaTag(id: string): Promise<MetaTagActionResult> {
  try {
    const res = await api.post<{ success: boolean; data: ApiMetaTag }>(
      `/meta-tags/${encodeURIComponent(id)}/toggle`,
    );
    return { success: true, metaTag: res.data?.data };
  } catch (err) {
    return { success: false, error: errorMessage(err, "Unable to toggle the meta tag.") };
  }
}

export async function deleteMetaTag(id: string): Promise<{ success: boolean; error?: string }> {
  try {
    await api.delete(`/meta-tags/${encodeURIComponent(id)}`);
    return { success: true };
  } catch (err) {
    return { success: false, error: errorMessage(err, "Unable to delete the meta tag.") };
  }
}
