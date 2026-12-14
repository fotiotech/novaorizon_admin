"use client";

// app/payment/payouts/page.tsx
// Platform-wide seller payout batches: filter, inspect allocations and
// reconcile processing/unknown batches as paid or failed (required note).

import { useCallback, useEffect, useMemo, useState } from "react";
import { Close, AccountBalance, Search, SearchOff } from "@mui/icons-material";
import { toast } from "react-hot-toast";
import {
  getPayoutBatchDetail,
  listPlatformPayoutBatches,
  PAYOUT_BATCH_STATUSES,
  reconcilePlatformPayoutBatch,
  type ApiPayoutBatch,
} from "@/lib/api/payout";

const INPUT_CLASS =
  "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground transition placeholder:text-muted-foreground/70 focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/40";

const statusStyles: Record<string, string> = {
  queued: "bg-slate-50 text-slate-700 ring-slate-600/20 dark:bg-slate-500/10 dark:text-slate-300",
  initiating: "bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-400",
  processing: "bg-sky-50 text-sky-700 ring-sky-600/20 dark:bg-sky-500/10 dark:text-sky-400",
  paid: "bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-400",
  failed: "bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-500/10 dark:text-rose-400",
  unknown: "bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-400",
  cancelled: "bg-muted text-muted-foreground ring-border",
};

function money(value: unknown, currency = "XAF"): string {
  const n = Number(value ?? 0);
  return `${Number.isFinite(n) ? n.toLocaleString("en-US") : "0"} ${currency}`;
}

function formatDate(value?: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString();
}

function StatusBadge({ status }: { status: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ring-1 ring-inset ${
        statusStyles[status] ?? statusStyles.cancelled
      }`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />
      {status || "unknown"}
    </span>
  );
}

export default function PayoutsPage() {
  const [batches, setBatches] = useState<ApiPayoutBatch[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(0);
  const [status, setStatus] = useState("all");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<ApiPayoutBatch | null>(null);
  const [allocations, setAllocations] = useState<any[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [reconcileOutcome, setReconcileOutcome] = useState<"paid" | "failed" | null>(null);
  const [reconcileNote, setReconcileNote] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const result = await listPlatformPayoutBatches({
      page,
      limit: 20,
      status: status === "all" ? undefined : status,
      search: query.trim() || undefined,
    });
    if (!result.success) {
      toast.error(result.error ?? "Unable to load payout batches.");
      setBatches([]);
      setTotal(0);
      setPages(0);
    } else {
      setBatches(result.batches);
      setTotal(result.total);
      setPages(result.pages);
    }
    setLoading(false);
  }, [page, status, query]);

  useEffect(() => {
    void load();
  }, [load]);

  const openBatch = async (batch: ApiPayoutBatch) => {
    setSelected(batch);
    setAllocations([]);
    setReconcileOutcome(null);
    setReconcileNote("");
    setDetailLoading(true);
    const result = await getPayoutBatchDetail(batch);
    setDetailLoading(false);
    if (!result.success || !result.batch) {
      toast.error(result.error ?? "Unable to load batch details.");
      return;
    }
    setSelected(result.batch);
    setAllocations(result.batch.allocations ?? []);
  };

  const submitReconcile = async () => {
    if (!selected || !reconcileOutcome) return;
    if (reconcileNote.trim().length < 3) {
      toast.error("Add a reconciliation note (at least 3 characters).");
      return;
    }
    setBusy(true);
    const result = await reconcilePlatformPayoutBatch(
      selected._id,
      reconcileOutcome,
      reconcileNote.trim(),
    );
    setBusy(false);
    if (!result.success) {
      toast.error(result.error ?? "Unable to reconcile the batch.");
      return;
    }
    toast.success(`Batch marked ${reconcileOutcome}.`);
    setSelected(null);
    void load();
  };

  const canReconcile = useMemo(
    () =>
      selected != null &&
      ["processing", "unknown"].includes(String(selected.status ?? "")),
    [selected],
  );

  return (
    <div className="min-h-screen bg-background">
      <div className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-semibold text-foreground">
              Seller payouts
            </h1>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {total} batch{total === 1 ? "" : "es"} across all stores
            </p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                className={`${INPUT_CLASS} pl-9`}
                placeholder="Store or processing number"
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
              className={INPUT_CLASS}
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setPage(1);
              }}
            >
              <option value="all">All statuses</option>
              {PAYOUT_BATCH_STATUSES.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 py-5">
        {loading ? (
          <div className="py-16 text-center text-sm text-muted-foreground">
            Loading payout batches…
          </div>
        ) : batches.length === 0 ? (
          <div className="flex flex-col items-center rounded-xl border border-border bg-card px-6 py-16 text-center">
            <SearchOff className="mb-3 h-6 w-6 text-muted-foreground" />
            <p className="text-sm font-medium text-foreground">
              No payout batches match this view
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Weekly batches are generated automatically for eligible stores.
            </p>
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl border border-border bg-card">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Store</th>
                  <th className="px-4 py-3">Period</th>
                  <th className="px-4 py-3">Scheduled</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3">Orders</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {batches.map((batch) => (
                  <tr
                    key={batch._id}
                    className="border-b border-border/60 last:border-0 hover:bg-muted/30"
                  >
                    <td className="px-4 py-3 font-medium text-foreground">
                      {batch.storeName || batch.sellerId}
                      <span className="block text-xs font-normal text-muted-foreground">
                        {batch.processingNumber || "—"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {batch.periodKey || "—"}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {formatDate(batch.scheduledAt)}
                    </td>
                    <td className="px-4 py-3 text-right font-medium text-foreground">
                      {money(batch.amount, batch.currency)}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {batch.orderCount}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={String(batch.status)} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        className="rounded-md px-2 py-1 text-xs font-medium text-primary hover:bg-primary/10"
                        onClick={() => void openBatch(batch)}
                      >
                        Details
                      </button>
                    </td>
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

      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Payout batch details"
          onClick={() => setSelected(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl border border-border bg-card p-5 shadow-xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                <AccountBalance className="text-primary" />
                <div>
                  <h2 className="text-lg font-semibold text-foreground">
                    {selected.storeName || "Payout batch"}
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    {selected.periodKey} · {selected.processingNumber || "no processing number"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="rounded-md p-1.5 hover:bg-muted"
                onClick={() => setSelected(null)}
                aria-label="Close"
              >
                <Close className="h-5 w-5" />
              </button>
            </div>

            <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
              <div>
                <dt className="text-xs text-muted-foreground">Status</dt>
                <dd className="mt-1">
                  <StatusBadge status={String(selected.status)} />
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Amount</dt>
                <dd className="mt-1 font-semibold text-foreground">
                  {money(selected.amount, selected.currency)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Scheduled</dt>
                <dd className="mt-1 text-foreground">
                  {formatDate(selected.scheduledAt)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Destination</dt>
                <dd className="mt-1 text-foreground">
                  {selected.destinationLabel || "—"}
                </dd>
              </div>
            </dl>

            <h3 className="mt-5 text-sm font-semibold text-foreground">
              Order allocations
            </h3>
            {detailLoading ? (
              <p className="py-3 text-sm text-muted-foreground">Loading…</p>
            ) : allocations.length === 0 ? (
              <p className="py-3 text-sm text-muted-foreground">
                No allocation details returned for this batch.
              </p>
            ) : (
              <ul className="mt-2 divide-y divide-border rounded-lg border border-border">
                {allocations.map((allocation, index) => (
                  <li
                    key={`${allocation.orderNumber}-${index}`}
                    className="flex items-center justify-between px-3 py-2 text-sm"
                  >
                    <span className="text-foreground">
                      {allocation.orderNumber}
                    </span>
                    <span className="text-muted-foreground">
                      {money(allocation.amount, selected.currency)}
                    </span>
                  </li>
                ))}
              </ul>
            )}

            {canReconcile && (
              <div className="mt-5 rounded-lg border border-amber-300/40 bg-amber-500/5 p-3">
                <h3 className="text-sm font-semibold text-foreground">
                  Reconcile batch
                </h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  Check the Monetbil dashboard first, then mark the batch paid or
                  failed. A note is required.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    className={`rounded-lg px-3 py-1.5 text-sm font-medium ${
                      reconcileOutcome === "paid"
                        ? "bg-emerald-600 text-white"
                        : "border border-border hover:bg-muted"
                    }`}
                    onClick={() => setReconcileOutcome("paid")}
                  >
                    Paid
                  </button>
                  <button
                    type="button"
                    className={`rounded-lg px-3 py-1.5 text-sm font-medium ${
                      reconcileOutcome === "failed"
                        ? "bg-rose-600 text-white"
                        : "border border-border hover:bg-muted"
                    }`}
                    onClick={() => setReconcileOutcome("failed")}
                  >
                    Failed
                  </button>
                </div>
                {reconcileOutcome && (
                  <div className="mt-3 space-y-2">
                    <textarea
                      className={`${INPUT_CLASS} min-h-[70px]`}
                      placeholder="Reconciliation note (required)"
                      value={reconcileNote}
                      onChange={(event) => setReconcileNote(event.target.value)}
                    />
                    <button
                      type="button"
                      className="rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
                      disabled={busy}
                      onClick={() => void submitReconcile()}
                    >
                      {busy ? "Saving…" : `Mark ${reconcileOutcome}`}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
