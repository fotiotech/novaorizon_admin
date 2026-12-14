"use client";

// app/orders/invoices/page.tsx
// Invoice register: browse/filter invoices, change status, open the printable
// document produced by the API (`GET /api/invoices/:invoiceNumber/document`).

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Close,
  Download,
  Receipt,
  Search,
  SearchOff,
} from "@mui/icons-material";
import { toast } from "react-hot-toast";
import {
  findInvoices,
  getInvoiceDocument,
  updateInvoiceStatus,
  type ApiInvoice,
  type InvoiceStatus,
} from "@/lib/api/invoice";

const STATUS_OPTIONS = ["all", "issued", "paid", "cancelled"] as const;
type StatusFilter = (typeof STATUS_OPTIONS)[number];

const INPUT_CLASS =
  "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground transition placeholder:text-muted-foreground/70 focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/40";

const statusStyles: Record<string, string> = {
  issued:
    "bg-sky-50 text-sky-700 ring-sky-600/20 dark:bg-sky-500/10 dark:text-sky-400 dark:ring-sky-500/20",
  paid:
    "bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-400 dark:ring-emerald-500/20",
  cancelled:
    "bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-500/10 dark:text-rose-400 dark:ring-rose-500/20",
};

function money(value: unknown): string {
  const n = Number(value ?? 0);
  return `${Number.isFinite(n) ? n.toLocaleString("en-US") : "0"} F`;
}

function formatDate(value?: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString();
}

function StatusBadge({ status }: { status: string }) {
  const cls = statusStyles[status] ?? "bg-muted text-muted-foreground ring-border";
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ring-1 ring-inset ${cls}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />
      {status || "unknown"}
    </span>
  );
}

export default function InvoicesPage() {
  const [invoices, setInvoices] = useState<ApiInvoice[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(0);
  const [status, setStatus] = useState<StatusFilter>("all");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [selected, setSelected] = useState<ApiInvoice | null>(null);

  const load = useCallback(
    async (targetPage = page) => {
      setLoading(true);
      const result = await findInvoices({
        page: targetPage,
        limit: 20,
        status: status === "all" ? undefined : status,
        search: query.trim() || undefined,
      });
      if (!result.success) {
        toast.error(result.error ?? "Unable to load invoices.");
        setInvoices([]);
        setTotal(0);
        setPages(0);
      } else {
        setInvoices(result.invoices ?? []);
        setTotal(result.total ?? 0);
        setPages(result.pages ?? 0);
      }
      setLoading(false);
    },
    [page, status, query],
  );

  useEffect(() => {
    void load(page);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, status]);

  const changeStatus = async (
    invoice: ApiInvoice,
    next: InvoiceStatus,
  ) => {
    setBusy(invoice.invoiceNumber);
    const result = await updateInvoiceStatus(invoice.invoiceNumber, next);
    setBusy(null);
    if (!result.success) {
      toast.error(result.error ?? "Unable to update the invoice.");
      return;
    }
    toast.success(`Invoice ${invoice.invoiceNumber} is now ${next}.`);
    setSelected((current) =>
      current && current.invoiceNumber === invoice.invoiceNumber
        ? { ...current, status: next }
        : current,
    );
    void load(page);
  };

  const openDocument = async (invoice: ApiInvoice, download: boolean) => {
    setBusy(invoice.invoiceNumber);
    const result = await getInvoiceDocument(invoice.invoiceNumber, { download });
    setBusy(null);
    if (!result.success || !result.blob) {
      toast.error(result.error ?? "Unable to open the invoice document.");
      return;
    }
    const url = URL.createObjectURL(result.blob);
    if (download) {
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `${invoice.invoiceNumber}.html`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
    } else {
      window.open(url, "_blank", "noopener,noreferrer");
    }
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };

  const visible = useMemo(() => invoices, [invoices]);

  return (
    <div className="min-h-screen bg-background">
      <div className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-semibold text-foreground">Invoices</h1>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {total} invoice{total === 1 ? "" : "s"} issued
            </p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                className={`${INPUT_CLASS} pl-9`}
                placeholder="Invoice or order number"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    setPage(1);
                    void load(1);
                  }
                }}
              />
            </div>
            <select
              className={INPUT_CLASS}
              value={status}
              onChange={(event) => {
                setPage(1);
                setStatus(event.target.value as StatusFilter);
              }}
            >
              {STATUS_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option === "all" ? "All statuses" : option}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 py-5">
        {loading ? (
          <div className="py-16 text-center text-sm text-muted-foreground">
            Loading invoices…
          </div>
        ) : visible.length === 0 ? (
          <div className="flex flex-col items-center rounded-xl border border-border bg-card px-6 py-16 text-center">
            <SearchOff className="mb-3 h-6 w-6 text-muted-foreground" />
            <p className="text-sm font-medium text-foreground">
              No invoices match this view
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Invoices are created automatically when an order is paid.
            </p>
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl border border-border bg-card">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Invoice</th>
                  <th className="px-4 py-3">Order</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Issued</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((invoice) => (
                  <tr
                    key={invoice._id ?? invoice.invoiceNumber}
                    className="border-b border-border/60 last:border-0 hover:bg-muted/30"
                  >
                    <td className="px-4 py-3 font-medium text-foreground">
                      <button
                        type="button"
                        className="text-primary hover:underline"
                        onClick={() => setSelected(invoice)}
                      >
                        {invoice.invoiceNumber}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {invoice.orderNumber}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {[invoice.firstName, invoice.lastName]
                        .filter(Boolean)
                        .join(" ") || invoice.email || "—"}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {formatDate(invoice.issuedAt)}
                    </td>
                    <td className="px-4 py-3 text-right font-medium text-foreground">
                      {money(invoice.total)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={String(invoice.status ?? "issued")} />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        <button
                          type="button"
                          className="rounded-md px-2 py-1 text-xs font-medium text-primary hover:bg-primary/10"
                          disabled={busy === invoice.invoiceNumber}
                          onClick={() => void openDocument(invoice, false)}
                        >
                          View
                        </button>
                        <button
                          type="button"
                          className="rounded-md px-2 py-1 text-xs font-medium text-muted-foreground hover:bg-muted"
                          disabled={busy === invoice.invoiceNumber}
                          onClick={() => void openDocument(invoice, true)}
                          aria-label="Download invoice"
                        >
                          <Download className="h-4 w-4" />
                        </button>
                      </div>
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
          aria-label="Invoice details"
          onClick={() => setSelected(null)}
        >
          <div
            className="w-full max-w-lg rounded-xl border border-border bg-card p-5 shadow-xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                <Receipt className="text-primary" />
                <div>
                  <h2 className="text-lg font-semibold text-foreground">
                    {selected.invoiceNumber}
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Order {selected.orderNumber}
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
                  <StatusBadge status={String(selected.status ?? "issued")} />
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Issued</dt>
                <dd className="mt-1 text-foreground">
                  {formatDate(selected.issuedAt)}
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="text-xs text-muted-foreground">Customer</dt>
                <dd className="mt-1 text-foreground">
                  {[selected.firstName, selected.lastName]
                    .filter(Boolean)
                    .join(" ") || selected.email || "—"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Subtotal</dt>
                <dd className="mt-1 text-foreground">{money(selected.subtotal)}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Tax</dt>
                <dd className="mt-1 text-foreground">{money(selected.tax)}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Shipping</dt>
                <dd className="mt-1 text-foreground">
                  {money(selected.shippingCost)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Discount</dt>
                <dd className="mt-1 text-foreground">
                  {money(selected.discount)}
                </dd>
              </div>
              <div className="col-span-2 border-t border-border pt-3">
                <dt className="text-xs text-muted-foreground">Total</dt>
                <dd className="mt-1 text-lg font-semibold text-foreground">
                  {money(selected.total)}
                </dd>
              </div>
            </dl>

            <div className="mt-5 flex flex-wrap gap-2">
              {(["issued", "paid", "cancelled"] as InvoiceStatus[])
                .filter((option) => option !== String(selected.status ?? "issued"))
                .map((option) => (
                  <button
                    key={option}
                    type="button"
                    disabled={busy === selected.invoiceNumber}
                    className="rounded-lg border border-border px-3 py-2 text-sm font-medium capitalize hover:bg-muted disabled:opacity-50"
                    onClick={() => void changeStatus(selected, option)}
                  >
                    Mark {option}
                  </button>
                ))}
              <button
                type="button"
                className="ml-auto rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
                onClick={() => void openDocument(selected, false)}
              >
                Open document
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
