// lib/api/customer-group.ts
import api from "@/lib/api";
import { isAxiosError } from "axios";

/**
 * Admin customer segments ("customer groups") — /api/customer-groups.
 * The backend exposes paginated reads and CRUD with a populated
 * `customers: [{ _id, name, email }]` array.
 */

/* ------------------------------ types ------------------------------ */

export interface CustomerGroupMember {
  _id: string;
  name?: string | null;
  email?: string | null;
}

export interface ApiCustomerGroup {
  _id: string;
  name: string;
  description?: string | null;
  customers: CustomerGroupMember[];
  isActive: boolean;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface CustomerGroupListOptions {
  page?: number;
  limit?: number;
  search?: string;
}

export interface CustomerGroupListResult {
  success: boolean;
  groups: ApiCustomerGroup[];
  total: number;
  page: number;
  pages: number;
  error?: string;
}

export interface CustomerGroupInput {
  name: string;
  description?: string | null;
  customers?: string[];
  isActive?: boolean;
}

export interface CustomerGroupActionResult {
  success: boolean;
  group?: ApiCustomerGroup;
  error?: string;
}

/* ----------------------------- helpers ----------------------------- */

function errorMessage(err: unknown, fallback: string): string {
  if (isAxiosError(err)) {
    const data = err.response?.data as
      | { error?: string; message?: string; errors?: Record<string, string[]> }
      | undefined;
    if (data?.errors) {
      const flat = Object.entries(data.errors)
        .flatMap(([field, msgs]) =>
          Array.isArray(msgs) ? msgs.map((m) => `${field}: ${m}`) : [],
        )
        .join("; ");
      if (flat) return flat;
    }
    return data?.error || data?.message || err.message || fallback;
  }
  return err instanceof Error ? err.message : fallback;
}

/* ------------------------------- list ------------------------------ */

/** GET /api/customer-groups — paginated + searchable. */
export async function listCustomerGroups(
  options: CustomerGroupListOptions = {},
): Promise<CustomerGroupListResult> {
  const { page = 1, limit = 20, search } = options;

  try {
    const res = await api.get<{
      data: {
        groups?: ApiCustomerGroup[];
        total?: number;
        page?: number;
        pages?: number;
      };
    }>("/customer-groups", {
      params: {
        page,
        limit,
        search: search?.trim() || undefined,
      },
    });

    const data = res.data?.data;
    return {
      success: true,
      groups: data?.groups ?? [],
      total: data?.total ?? 0,
      page: data?.page ?? page,
      pages: data?.pages ?? 0,
    };
  } catch (err) {
    console.error("Error fetching customer groups:", err);
    return {
      success: false,
      groups: [],
      total: 0,
      page,
      pages: 0,
      error: errorMessage(err, "Unable to load customer segments."),
    };
  }
}

/* ------------------------------ create ----------------------------- */

/** POST /api/customer-groups — admin only. */
export async function createCustomerGroup(
  input: CustomerGroupInput,
): Promise<CustomerGroupActionResult> {
  try {
    const res = await api.post<{ success: boolean; data: ApiCustomerGroup }>(
      "/customer-groups",
      input,
    );
    return { success: true, group: res.data.data };
  } catch (err) {
    return {
      success: false,
      error: errorMessage(err, "Unable to create customer segment."),
    };
  }
}

/* ------------------------------ update ----------------------------- */

/** PATCH /api/customer-groups/:id — admin only. */
export async function updateCustomerGroup(
  groupId: string,
  input: Partial<CustomerGroupInput>,
): Promise<CustomerGroupActionResult> {
  try {
    const res = await api.patch<{ success: boolean; data: ApiCustomerGroup }>(
      `/customer-groups/${encodeURIComponent(groupId)}`,
      input,
    );
    return { success: true, group: res.data.data };
  } catch (err) {
    if (isAxiosError(err) && err.response?.status === 404) {
      return { success: false, error: "Customer segment not found." };
    }
    return {
      success: false,
      error: errorMessage(err, "Unable to update customer segment."),
    };
  }
}

/* ------------------------------ delete ----------------------------- */

/** DELETE /api/customer-groups/:id — admin only. */
export async function deleteCustomerGroup(
  groupId: string,
): Promise<{ success: boolean; error?: string }> {
  try {
    await api.delete(`/customer-groups/${encodeURIComponent(groupId)}`);
    return { success: true };
  } catch (err) {
    if (isAxiosError(err) && err.response?.status === 404) {
      return { success: false, error: "Customer segment not found." };
    }
    return {
      success: false,
      error: errorMessage(err, "Unable to delete customer segment."),
    };
  }
}
