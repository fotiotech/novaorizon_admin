"use client";

// app/reports/audit-logs/page.tsx
// Read-only audit trail of privileged admin actions (orders, returns, roles,
// and any future action instrumented with recordAudit()).

import { useCallback, useEffect, useState } from "react";
import { FactCheck, Search, SearchOff } from "@mui/icons-material";
import { toast } from "react-hot-toast";
import {
  getAuditLogFacets,
  listAuditLogs,
  type ApiAuditLog,
} from "@/lib/api/audit-log";

const INPUT_CLASS =
  "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground transition placeholder:text-muted-foreground/70 focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/40";

function formatDateTime(value?: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString();
}

export default function AuditLogsPage() {
  const [logs, setLogs] = useState<ApiAuditLog[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(0);
  const [action, setAction] = useState("all");
  const [entityType, setEntityType] = useState("all");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [facets, setFacets] = useState<{ actions: string[]; entityTypes: string[] }>({
    actions: [],
    entityTypes: [],
  });

  useEffect(() => {
    void getAuditLogFacets().then(setFacets);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    const result = await listAuditLogs({
      page,
      limit: 30,
      action,
      entityType,
      search: query.trim() || undefined,
    });
    if (!result.success) {
      toast.error(result.error ?? "Unable to load the audit trail.");
      setLogs([]);
      setTotal(0);
      setPages(0);
    } else {
      setLogs(result.logs);
      setTotal(result.total);
      setPages(result.pages);
    }
    setLoading(false);
  }, [page, action, entityType, query]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="mx-auto w-full max-w-7xl">
      <div className="mb-4 flex flex-col gap-2 lg:flex-row lg:items-center">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            className={`${INPUT_CLASS} pl-9`}
            placeholder="Search summary, actor, entity"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                setPage(1);
                void load();
              }
            }}
          />
        </div>
        <select
          className={`${INPUT_CLASS} lg:w-56`}
          value={action}
          onChange={(event) => {
            setAction(event.target.value);
            setPage(1);
          }}
        >
          <option value="all">All actions</option>
          {facets.actions.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
        <select
          className={`${INPUT_CLASS} lg:w-44`}
          value={entityType}
          onChange={(event) => {
            setEntityType(event.target.value);
            setPage(1);
          }}
        >
          <option value="all">All entities</option>
          {facets.entityTypes.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      </div>

      <div className="mb-3 text-xs text-muted-foreground">
        {total} recorded action{total === 1 ? "" : "s"}
      </div>

      {loading ? (
        <div className="py-16 text-center text-sm text-muted-foreground">
          Loading audit trail…
        </div>
      ) : logs.length === 0 ? (
        <div className="flex flex-col items-center rounded-xl border border-border bg-card px-6 py-16 text-center">
          <SearchOff className="mb-3 h-6 w-6 text-muted-foreground" />
          <p className="text-sm font-medium text-foreground">No audit entries yet</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Order status changes, return resolutions and role changes are recorded here.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-4 py-3">When</th>
                <th className="px-4 py-3">Actor</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Entity</th>
                <th className="px-4 py-3">Summary</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((log) => (
                <tr key={log._id} className="border-b border-border/60 last:border-0 hover:bg-muted/30">
                  <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">
                    {formatDateTime(log.createdAt)}
                  </td>
                  <td className="px-4 py-3 text-xs text-foreground">
                    {log.actorName || "—"}
                    {log.actorRole && (
                      <span className="block text-[11px] text-muted-foreground">{log.actorRole}</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded-full bg-muted px-2 py-0.5 font-mono text-[11px] text-muted-foreground">
                      {log.action}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">
                    {log.entityType}
                    {log.entityId && <span className="block font-mono">{log.entityId}</span>}
                  </td>
                  <td className="px-4 py-3 text-foreground">{log.summary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {pages > 1 && (
        <div className="mt-4 flex items-center justify-between text-sm text-muted-foreground">
          <span>
            Page {page} of {pages}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              className="rounded-md border border-border px-3 py-1.5 disabled:opacity-40"
              disabled={page <= 1}
              onClick={() => setPage((value) => Math.max(1, value - 1))}
            >
              Previous
            </button>
            <button
              type="button"
              className="rounded-md border border-border px-3 py-1.5 disabled:opacity-40"
              disabled={page >= pages}
              onClick={() => setPage((value) => value + 1)}
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
