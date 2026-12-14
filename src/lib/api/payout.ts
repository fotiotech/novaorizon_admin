// lib/api/payout.ts
import api from "@/lib/api";
import { isAxiosError } from "axios";
import {
  getAdminSellerStore,
  reconcileAdminSellerPayoutBatch,
} from "@/lib/api/seller";

/**
 * Platform-wide seller payout batches — /api/sellers/admin/payout-batches.
 * Reconcile actions reuse the existing seller payout endpoints.
 */

/* ------------------------------ types ------------------------------ */

export interface PayoutAllocation {
  orderId?: string;
  orderNumber: string;
  fulfillmentId?: string;
  amount: number;
}

export interface ApiPayoutBatch {
  _id: string;
  sellerId: string;
  storeName?: string | null;
  amount: number;
  currency: string;
  status: string;
  periodKey: string;
  periodStart?: string | null;
  periodEnd?: string | null;
  scheduledAt?: string | null;
  processingNumber: string;
  destinationLabel?: string | null;
  orderCount: number;
  createdAt?: string | null;
  [k: string]: any;
}

export interface PayoutBatchListOptions {
  page?: number;
  limit?: number;
  status?: string;
  search?: string;
}

export interface PayoutBatchListResult {
  success: boolean;
  batches: ApiPayoutBatch[];
  total: number;
  page: number;
  pages: number;
  error?: string;
}

export interface PayoutBatchDetailResult {
  success: boolean;
  batch?: ApiPayoutBatch & { allocations?: PayoutAllocation[] };
  error?: string;
}

export const PAYOUT_BATCH_STATUSES = [
  "queued",
  "initiating",
  "processing",
  "paid",
  "failed",
  "unknown",
  "cancelled",
] as const;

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

/** GET /api/sellers/admin/payout-batches — platform-wide, paginated. */
export async function listPlatformPayoutBatches(
  options: PayoutBatchListOptions = {},
): Promise<PayoutBatchListResult> {
  const { page = 1, limit = 20, status, search } = options;

  try {
    const res = await api.get<{
      data: {
        batches?: ApiPayoutBatch[];
        total?: number;
        page?: number;
        pages?: number;
      };
    }>("/sellers/admin/payout-batches", {
      params: {
        page,
        limit,
        status: status || undefined,
        search: search?.trim() || undefined,
      },
    });

    const data = res.data?.data;
    return {
      success: true,
      batches: data?.batches ?? [],
      total: data?.total ?? 0,
      page: data?.page ?? page,
      pages: data?.pages ?? 0,
    };
  } catch (err) {
    console.error("Error fetching payout batches:", err);
    return {
      success: false,
      batches: [],
      total: 0,
      page,
      pages: 0,
      error: errorMessage(err, "Unable to load payout batches."),
    };
  }
}

/* ------------------------------ detail ----------------------------- */

/**
 * The platform list omits `allocations`; per-store store detail exposes the
 * raw batch documents, so load those lazily for the detail modal.
 */
export async function getPayoutBatchDetail(
  batch: Pick<ApiPayoutBatch, "_id" | "sellerId">,
): Promise<PayoutBatchDetailResult> {
  try {
    const data = await getAdminSellerStore(batch.sellerId);
    const raw = (Array.isArray(data?.payoutBatches) ? data.payoutBatches : []).find(
      (entry: any) => String(entry?._id) === String(batch._id),
    );
    if (!raw) {
      return { success: false, error: "Payout batch not found for this store." };
    }
    return {
      success: true,
      batch: {
        ...batch,
        ...raw,
        sellerId: String(raw.sellerId ?? batch.sellerId),
        allocations: Array.isArray(raw.allocations) ? raw.allocations : [],
      },
    };
  } catch (err) {
    return {
      success: false,
      error: errorMessage(err, "Unable to load payout batch details."),
    };
  }
}

/* ---------------------------- reconcile ---------------------------- */

/** PATCH /api/sellers/admin/payout-batches/:batchId/reconcile */
export async function reconcilePlatformPayoutBatch(
  batchId: string,
  status: "paid" | "failed",
  note: string,
): Promise<{ success: boolean; data?: any; error?: string }> {
  try {
    const data = await reconcileAdminSellerPayoutBatch(batchId, status, note);
    return { success: true, data };
  } catch (err) {
    return {
      success: false,
      error: errorMessage(err, "Unable to reconcile this payout batch."),
    };
  }
}
