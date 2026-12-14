// lib/api/audit-log.ts
import api from "@/lib/api";
import { isAxiosError } from "axios";

/** Admin audit trail — /api/audit-logs. */

export interface ApiAuditLog {
  _id: string;
  actorId?: string | null;
  actorName?: string | null;
  actorRole?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  summary: string;
  metadata?: Record<string, unknown> | null;
  createdAt?: string | null;
}

export interface AuditLogListResult {
  success: boolean;
  logs: ApiAuditLog[];
  total: number;
  page: number;
  pages: number;
  error?: string;
}

export interface AuditLogFacets {
  actions: string[];
  entityTypes: string[];
}

function errorMessage(err: unknown, fallback: string): string {
  if (isAxiosError(err)) {
    const data = err.response?.data as
      | { error?: string; message?: string }
      | undefined;
    return data?.error || data?.message || err.message || fallback;
  }
  return err instanceof Error ? err.message : fallback;
}

export async function listAuditLogs(
  options: {
    page?: number;
    limit?: number;
    action?: string;
    entityType?: string;
    search?: string;
  } = {},
): Promise<AuditLogListResult> {
  const { page = 1, limit = 30, action, entityType, search } = options;
  try {
    const res = await api.get<{
      data: { logs?: ApiAuditLog[]; total?: number; page?: number; pages?: number };
    }>("/audit-logs", {
      params: {
        page,
        limit,
        action: action && action !== "all" ? action : undefined,
        entityType: entityType && entityType !== "all" ? entityType : undefined,
        search: search?.trim() || undefined,
      },
    });
    const data = res.data?.data;
    return {
      success: true,
      logs: data?.logs ?? [],
      total: data?.total ?? 0,
      page: data?.page ?? page,
      pages: data?.pages ?? 0,
    };
  } catch (err) {
    return {
      success: false,
      logs: [],
      total: 0,
      page,
      pages: 0,
      error: errorMessage(err, "Unable to load the audit trail."),
    };
  }
}

export async function getAuditLogFacets(): Promise<AuditLogFacets> {
  try {
    const res = await api.get<{ data: AuditLogFacets }>("/audit-logs/facets");
    return {
      actions: res.data?.data?.actions ?? [],
      entityTypes: res.data?.data?.entityTypes ?? [],
    };
  } catch {
    return { actions: [], entityTypes: [] };
  }
}
