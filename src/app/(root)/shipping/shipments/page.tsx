"use client";

// app/shipping/shipments/page.tsx
// Shipment register: search/filter, advance the delivery status, edit the
// tracking number/carrier and inspect the linked order.

import { useCallback, useEffect, useMemo, useState } from "react";
import { Close, LocalShipping, Search, SearchOff } from "@mui/icons-material";
import { toast } from "react-hot-toast";
import {
  getAllShippings,
  nextShippingStatuses,
  updateShipping,
  updateShippingStatus,
} from "@/lib/api/shipping";

const INPUT_CLASS =
  "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground transition placeholder:text-muted-foreground/70 focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/40";

const SHIPMENT_STATUSES = [
  "processing",
  "assigned",
  "in_transit",
  "delivered",
  "returned",
  "cancelled",
] as const;

const statusStyles: Record<string, string> = {
  processing: "bg-sky-50 text-sky-700 ring-sky-600/20 dark:bg-sky-500/10 dark:text-sky-400",
  assigned: "bg-indigo-50 text-indigo-700 ring-indigo-600/20 dark:bg-indigo-500/10 dark:text-indigo-400",
  in_transit: "bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-400",
  delivered: "bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-400",
  completed: "bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-400",
  returned: "bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-500/10 dark:text-rose-400",
  cancelled: "bg-muted text-muted-foreground ring-border",
};

function label(value: string): string {
  return value
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function formatDate(value?: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString();
}

function StatusBadge({ status }: { status: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${
        statusStyles[status] ?? statusStyles.cancelled
      }`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />
      {label(status || "unknown")}
    </span>
  );
}

export default function ShipmentsPage() {
  const [shipments, setShipments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState("all");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<any | null>(null);
  const [trackingNumber, setTrackingNumber] = useState("");
  const [carrier, setCarrier] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await getAllShippings();
      setShipments(rows);
    } catch (error) {
      console.error("Failed to load shipments", error);
      toast.error("Unable to load shipments.");
      setShipments([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const openShipment = (shipment: any) => {
    setSelected(shipment);
    setTrackingNumber(String(shipment.trackingNumber ?? ""));
    setCarrier(String(shipment.carrier ?? ""));
  };

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return shipments.filter((shipment) => {
      const matchesStatus = status === "all" || shipment.status === status;
      const haystack = [
        shipment.orderNumber,
        shipment.trackingNumber,
        shipment.carrier,
        shipment.customerName,
        shipment.customerEmail,
        shipment.status,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return matchesStatus && (!needle || haystack.includes(needle));
    });
  }, [shipments, status, query]);

  const advance = async (shipment: any, next: string) => {
    setBusy(true);
    const result = await updateShippingStatus(shipment._id, next);
    setBusy(false);
    if (!result.success) {
      toast.error(result.error ?? "Unable to update the shipment.");
      return;
    }
    toast.success(`Shipment marked ${label(next)}.`);
    setSelected(null);
    void load();
  };

  const saveDetails = async () => {
    if (!selected) return;
    setBusy(true);
    const result = await updateShipping(selected._id, {
      trackingNumber: trackingNumber.trim() || null,
      carrier: carrier.trim() || selected.carrier,
    });
    setBusy(false);
    if (!result.success) {
      toast.error(result.error ?? "Unable to save the shipment.");
      return;
    }
    toast.success("Shipment updated.");
    setSelected((current: any) => ({
      ...current,
      trackingNumber: trackingNumber.trim() || null,
      carrier: carrier.trim() || current.carrier,
    }));
    void load();
  };

  return (
    <div className="min-h-screen bg-background">
      <div className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-semibold text-foreground">Shipments</h1>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {visible.length} of {shipments.length} shipment
              {shipments.length === 1 ? "" : "s"}
            </p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                className={`${INPUT_CLASS} pl-9`}
                placeholder="Order, tracking, customer"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </div>
            <select
              className={INPUT_CLASS}
              value={status}
              onChange={(event) => setStatus(event.target.value)}
            >
              <option value="all">All statuses</option>
              {SHIPMENT_STATUSES.map((option) => (
                <option key={option} value={option}>
                  {label(option)}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 py-5">
        {loading ? (
          <div className="py-16 text-center text-sm text-muted-foreground">
            Loading shipments…
          </div>
        ) : visible.length === 0 ? (
          <div className="flex flex-col items-center rounded-xl border border-border bg-card px-6 py-16 text-center">
            <SearchOff className="mb-3 h-6 w-6 text-muted-foreground" />
            <p className="text-sm font-medium text-foreground">
              No shipments match this view
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Create a shipment from an order detail page to start tracking.
            </p>
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl border border-border bg-card">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Shipment</th>
                  <th className="px-4 py-3">Order</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Carrier</th>
                  <th className="px-4 py-3">Tracking</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {visible.map((shipment) => (
                  <tr
                    key={shipment._id}
                    className="border-b border-border/60 last:border-0 hover:bg-muted/30"
                  >
                    <td className="px-4 py-3 font-medium text-foreground">
                      #{String(shipment._id).slice(-6)}
                      <span className="block text-xs font-normal text-muted-foreground">
                        {formatDate(shipment.createdAt)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {shipment.orderNumber ?? "—"}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {shipment.customerName || shipment.customerEmail || "—"}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {shipment.carrier || "—"}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                      {shipment.trackingNumber || "—"}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={String(shipment.status)} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        className="rounded-md px-2 py-1 text-xs font-medium text-primary hover:bg-primary/10"
                        onClick={() => openShipment(shipment)}
                      >
                        Manage
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Shipment details"
          onClick={() => setSelected(null)}
        >
          <div
            className="w-full max-w-lg rounded-xl border border-border bg-card p-5 shadow-xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                <LocalShipping className="text-primary" />
                <div>
                  <h2 className="text-lg font-semibold text-foreground">
                    Shipment #{String(selected._id).slice(-6)}
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Order {selected.orderNumber ?? "—"}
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

            <div className="mt-4 grid grid-cols-2 gap-3">
              <div>
                <dt className="text-xs text-muted-foreground">Status</dt>
                <dd className="mt-1">
                  <StatusBadge status={String(selected.status)} />
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Address</dt>
                <dd className="mt-1 text-sm text-foreground">
                  {[selected.address?.street, selected.address?.city, selected.address?.country]
                    .filter(Boolean)
                    .join(", ") || "—"}
                </dd>
              </div>
              <div>
                <label className="text-xs text-muted-foreground" htmlFor="carrier-input">
                  Carrier
                </label>
                <input
                  id="carrier-input"
                  className={`${INPUT_CLASS} mt-1`}
                  value={carrier}
                  onChange={(event) => setCarrier(event.target.value)}
                />
              </div>
              <div>
                <label className="text-xs text-muted-foreground" htmlFor="tracking-input">
                  Tracking number
                </label>
                <input
                  id="tracking-input"
                  className={`${INPUT_CLASS} mt-1 font-mono`}
                  value={trackingNumber}
                  onChange={(event) => setTrackingNumber(event.target.value)}
                />
              </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                className="rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
                disabled={busy}
                onClick={() => void saveDetails()}
              >
                Save details
              </button>
              {nextShippingStatuses(String(selected.status)).map((next) => (
                <button
                  key={next}
                  type="button"
                  className="rounded-lg border border-border px-3 py-2 text-sm font-medium hover:bg-muted disabled:opacity-50"
                  disabled={busy}
                  onClick={() => void advance(selected, next)}
                >
                  Mark {label(next)}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
