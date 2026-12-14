// app/inventory/stock/page.tsx
"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Close, Edit, Search, SearchOff, Warning } from "@mui/icons-material";
import toast from "react-hot-toast";
import {
  getInventory,
  getInventoryStats,
  updateInventory,
  type InventoryItem,
  type InventoryListingRow,
  type InventoryStats,
  type InventoryStockStatus,
  type InventoryUpdatePayload,
} from "@/lib/api/inventory";

const stockStyles: Record<InventoryStockStatus, string> = {
  in_stock:
    "bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-400 dark:ring-emerald-500/20",
  low_stock:
    "bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-400 dark:ring-amber-500/20",
  out_of_stock:
    "bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-500/10 dark:text-rose-400 dark:ring-rose-500/20",
};

const stockLabels: Record<InventoryStockStatus, string> = {
  in_stock: "In stock",
  low_stock: "Low stock",
  out_of_stock: "Out of stock",
};

const INPUT_CLASS =
  "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground transition placeholder:text-muted-foreground/70 focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-50";

function StatusBadge({ status }: { status: InventoryStockStatus }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${stockStyles[status]}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />
      {stockLabels[status]}
    </span>
  );
}

function StatCard({
  label,
  count,
  hint,
  tone,
}: {
  label: string;
  count: number;
  hint: string;
  tone: InventoryStockStatus;
}) {
  return (
    <div className="rounded-2xl bg-muted/40 p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <p className="mt-2 text-3xl font-semibold tracking-tight text-foreground">
        {count}
      </p>
      <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
      <span
        className={`mt-3 inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${stockStyles[tone]}`}
      >
        {stockLabels[tone]}
      </span>
    </div>
  );
}

/**
 * Editable stock draft for the product: platform pool (or variant rows) plus
 * each seller offer's stock. Quantities are held as strings while editing.
 */
interface StockDraft {
  threshold: string;
  rootQuantity: string;
  variants: Record<string, string>;
  listings: Record<
    string,
    { quantity: string; variants: Record<string, string> }
  >;
}

function draftFromItem(item: InventoryItem): StockDraft {
  const listings: StockDraft["listings"] = {};
  for (const listing of item.listings) {
    listings[listing.listingId] = {
      quantity: listing.hasVariants ? "" : String(listing.quantity),
      variants: Object.fromEntries(
        listing.variants.map((variant) => [
          variant.variantId,
          String(variant.quantity),
        ]),
      ),
    };
  }
  return {
    threshold: String(item.lowStockThreshold),
    rootQuantity: String(item.platformStock),
    variants: Object.fromEntries(
      item.variants.map((variant) => [variant.variantId, String(variant.quantity)]),
    ),
    listings,
  };
}

function parseQty(value: string): number | null {
  const n = Number(value);
  if (!Number.isFinite(n) || !Number.isInteger(n) || n < 0) return null;
  return n;
}

function StockEditorModal({
  item,
  draft,
  onChange,
  onClose,
  onSave,
  saving,
  error,
}: {
  item: InventoryItem;
  draft: StockDraft;
  onChange: (next: StockDraft) => void;
  onClose: () => void;
  onSave: () => void;
  saving: boolean;
  error: string | null;
}) {
  const setRootQuantity = (value: string) =>
    onChange({ ...draft, rootQuantity: value });
  const setThreshold = (value: string) =>
    onChange({ ...draft, threshold: value });
  const setVariant = (variantId: string, value: string) =>
    onChange({
      ...draft,
      variants: { ...draft.variants, [variantId]: value },
    });
  const setListingQuantity = (listingId: string, value: string) =>
    onChange({
      ...draft,
      listings: {
        ...draft.listings,
        [listingId]: {
          quantity: value,
          variants: draft.listings[listingId]?.variants ?? {},
        },
      },
    });
  const setListingVariant = (
    listingId: string,
    variantId: string,
    value: string,
  ) =>
    onChange({
      ...draft,
      listings: {
        ...draft.listings,
        [listingId]: {
          quantity: draft.listings[listingId]?.quantity ?? "",
          variants: {
            ...(draft.listings[listingId]?.variants ?? {}),
            [variantId]: value,
          },
        },
      },
    });

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-3 sm:items-center">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-2xl bg-card shadow-xl">
        <div className="flex items-start justify-between gap-3 px-4 pb-3 pt-4 sm:px-5">
          <div className="min-w-0">
            <h2 className="truncate text-lg font-semibold text-foreground">
              {item.productName || "Untitled product"}
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {item.sku ? `SKU ${item.sku}` : "No SKU"} ·{" "}
              {item.stockQuantity} on hand · {item.availableQuantity} available
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-lg p-1.5 text-muted-foreground transition hover:bg-muted"
            aria-label="Close stock editor"
          >
            <Close fontSize="small" />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 pb-4 sm:px-5">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Low-stock threshold
            </label>
            <input
              type="number"
              min={0}
              inputMode="numeric"
              value={draft.threshold}
              onChange={(event) => setThreshold(event.target.value)}
              disabled={saving}
              className={`${INPUT_CLASS} max-w-[160px]`}
            />
          </div>

          <section className="rounded-xl bg-muted/40 p-3">
            <h3 className="text-sm font-semibold text-foreground">
              Platform stock
            </h3>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {item.hasVariants
                ? "Canonical variant quantities used by checkout."
                : "Canonical product quantity used by checkout."}
            </p>
            {item.hasVariants ? (
              <div className="mt-3 space-y-2">
                {item.variants.map((variant) => (
                  <div
                    key={variant.variantId}
                    className="flex flex-wrap items-center gap-3 rounded-lg bg-background/70 px-3 py-2"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-foreground">
                        {variant.label}
                      </p>
                      <p className="truncate text-[11px] text-muted-foreground">
                        {variant.sku ? `SKU ${variant.sku}` : variant.variantId}
                        {variant.reserved > 0
                          ? ` · ${variant.reserved} reserved`
                          : ""}
                      </p>
                    </div>
                    <label className="flex items-center gap-2 text-xs text-muted-foreground">
                      Qty
                      <input
                        type="number"
                        min={0}
                        inputMode="numeric"
                        value={draft.variants[variant.variantId] ?? ""}
                        onChange={(event) =>
                          setVariant(variant.variantId, event.target.value)
                        }
                        disabled={saving}
                        className={`${INPUT_CLASS} w-24`}
                        aria-label={`Stock for ${variant.label}`}
                      />
                    </label>
                  </div>
                ))}
              </div>
            ) : (
              <div className="mt-3 flex items-center gap-2">
                <label className="text-xs text-muted-foreground">Quantity</label>
                <input
                  type="number"
                  min={0}
                  inputMode="numeric"
                  value={draft.rootQuantity}
                  onChange={(event) => setRootQuantity(event.target.value)}
                  disabled={saving}
                  className={`${INPUT_CLASS} w-28`}
                  aria-label="Platform stock quantity"
                />
              </div>
            )}
          </section>

          <section className="rounded-xl bg-muted/40 p-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-foreground">
                  Seller offers
                </h3>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Offer stock is independent from platform stock. Reserved units
                  cannot be reduced.
                </p>
              </div>
              <span className="rounded-full bg-background px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                {item.listings.length}
              </span>
            </div>
            {item.listings.length === 0 ? (
              <p className="mt-3 text-xs text-muted-foreground">
                No seller offers for this product yet.
              </p>
            ) : (
              <div className="mt-3 space-y-3">
                {item.listings.map((listing: InventoryListingRow) => {
                  const listingDraft = draft.listings[listing.listingId];
                  return (
                    <div
                      key={listing.listingId}
                      className="rounded-lg bg-background/70 p-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-foreground">
                            {listing.sellerName}
                          </p>
                          <p className="truncate text-[11px] text-muted-foreground">
                            {listing.sellerSku
                              ? `Seller SKU ${listing.sellerSku}`
                              : "No seller SKU"}
                            {listing.reserved > 0
                              ? ` · ${listing.reserved} reserved`
                              : ""}
                          </p>
                        </div>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                            listing.isActive
                              ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400"
                              : "bg-muted text-muted-foreground"
                          }`}
                        >
                          {listing.isActive ? "Active" : "Paused"}
                        </span>
                      </div>
                      {listing.hasVariants ? (
                        <div className="mt-2 space-y-2">
                          {listing.variants.map((variant) => (
                            <div
                              key={variant.variantId}
                              className="flex flex-wrap items-center justify-between gap-2"
                            >
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-xs font-medium text-foreground">
                                  {variant.label}
                                </p>
                                <p className="text-[11px] text-muted-foreground">
                                  {variant.isActive
                                    ? variant.reserved > 0
                                      ? `${variant.reserved} reserved`
                                      : "Offer variant"
                                    : "Variant not offered"}
                                </p>
                              </div>
                              <input
                                type="number"
                                min={0}
                                inputMode="numeric"
                                value={
                                  listingDraft?.variants[variant.variantId] ?? ""
                                }
                                onChange={(event) =>
                                  setListingVariant(
                                    listing.listingId,
                                    variant.variantId,
                                    event.target.value,
                                  )
                                }
                                disabled={saving || !variant.isActive}
                                className={`${INPUT_CLASS} w-24`}
                                aria-label={`Offer stock for ${variant.label}`}
                              />
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="mt-2 flex items-center gap-2">
                          <label className="text-xs text-muted-foreground">
                            Offer quantity
                          </label>
                          <input
                            type="number"
                            min={0}
                            inputMode="numeric"
                            value={listingDraft?.quantity ?? ""}
                            onChange={(event) =>
                              setListingQuantity(
                                listing.listingId,
                                event.target.value,
                              )
                            }
                            disabled={saving}
                            className={`${INPUT_CLASS} w-28`}
                            aria-label={`Offer stock for ${listing.sellerName}`}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {error ? (
            <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          ) : null}
        </div>

        <div className="flex justify-end gap-2 border-t border-border/60 px-4 py-3 sm:px-5">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-lg bg-muted px-4 py-2 text-sm font-medium text-foreground transition hover:bg-muted/80 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onSave}
            disabled={saving}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition hover:bg-primary/90 disabled:opacity-60"
          >
            {saving ? "Saving…" : "Save stock"}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function InventoryPage() {
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [stats, setStats] = useState<InventoryStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | InventoryStockStatus>("all");
  const [editing, setEditing] = useState<InventoryItem | null>(null);
  const [draft, setDraft] = useState<StockDraft | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const loadInventory = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [nextItems, nextStats] = await Promise.all([
        getInventory(),
        getInventoryStats(),
      ]);
      setItems(nextItems);
      setStats(nextStats);
    } catch (err: any) {
      console.error("Failed to load inventory:", err);
      setError(
        err?.response?.data?.error ||
          err?.message ||
          "Failed to load inventory",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadInventory();
  }, [loadInventory]);

  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    return items.filter((item) => {
      if (filter !== "all" && item.stockStatus !== filter) return false;
      if (!term) return true;
      return (
        item.productName.toLowerCase().includes(term) ||
        item.sku.toLowerCase().includes(term)
      );
    });
  }, [items, query, filter]);

  const openEditor = (item: InventoryItem) => {
    setEditing(item);
    setDraft(draftFromItem(item));
    setModalError(null);
  };

  const closeEditor = () => {
    if (saving) return;
    setEditing(null);
    setDraft(null);
    setModalError(null);
  };

  const saveDraft = async () => {
    if (!editing || !draft) return;
    const threshold = parseQty(draft.threshold);
    if (threshold === null) {
      setModalError("Threshold must be a non-negative whole number.");
      return;
    }
    const payload: InventoryUpdatePayload = { lowStockThreshold: threshold };

    if (editing.hasVariants) {
      const variants: Array<{ variantId: string; quantity: number }> = [];
      for (const variant of editing.variants) {
        const value = parseQty(draft.variants[variant.variantId] ?? "");
        if (value === null) {
          setModalError(`Enter a valid quantity for ${variant.label}.`);
          return;
        }
        if (value < variant.reserved) {
          setModalError(
            `${variant.label} cannot be lower than its reserved units (${variant.reserved}).`,
          );
          return;
        }
        variants.push({ variantId: variant.variantId, quantity: value });
      }
      payload.variants = variants;
    } else {
      const quantity = parseQty(draft.rootQuantity);
      if (quantity === null) {
        setModalError("Platform quantity must be a non-negative whole number.");
        return;
      }
      payload.quantity = quantity;
    }

    if (editing.listings.length > 0) {
      const listings: NonNullable<InventoryUpdatePayload["listings"]> = [];
      for (const listing of editing.listings) {
        const listingDraft = draft.listings[listing.listingId];
        if (listing.hasVariants) {
          const variants: Array<{ variantId: string; quantity: number }> = [];
          for (const variant of listing.variants) {
            if (!variant.isActive) continue;
            const value = parseQty(
              listingDraft?.variants[variant.variantId] ?? "",
            );
            if (value === null) {
              setModalError(
                `Enter a valid offer quantity for ${listing.sellerName} · ${variant.label}.`,
              );
              return;
            }
            if (value < variant.reserved) {
              setModalError(
                `${listing.sellerName} · ${variant.label} cannot be lower than its reserved units (${variant.reserved}).`,
              );
              return;
            }
            variants.push({ variantId: variant.variantId, quantity: value });
          }
          if (variants.length > 0) {
            listings.push({ listingId: listing.listingId, variants });
          }
        } else {
          const value = parseQty(listingDraft?.quantity ?? "");
          if (value === null) {
            setModalError(
              `Enter a valid offer quantity for ${listing.sellerName}.`,
            );
            return;
          }
          if (value < listing.reserved) {
            setModalError(
              `${listing.sellerName} stock cannot be lower than its reserved units (${listing.reserved}).`,
            );
            return;
          }
          listings.push({ listingId: listing.listingId, quantity: value });
        }
      }
      payload.listings = listings;
    }

    setSaving(true);
    setModalError(null);
    const result = await updateInventory(editing.product_id, payload);
    setSaving(false);
    if (!result.success) {
      setModalError(result.error || "Could not save stock.");
      return;
    }
    toast.success("Stock updated.");
    setEditing(null);
    setDraft(null);
    await loadInventory();
  };

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <span className="h-8 w-8 animate-spin rounded-full border-2 border-border border-t-primary" />
      </div>
    );
  }

  const counts = stats?.stats;
  const lowAlerts = stats?.lowStockAlerts ?? [];

  return (
    <div className="mx-auto w-full max-w-6xl px-3 py-4">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-foreground">Inventory</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Track platform stock, per-variant quantities and seller-offer stock
            in one place.
          </p>
        </div>
        <label className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" fontSize="small" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search product or SKU…"
            className="w-full rounded-lg border border-input bg-background py-2 pl-9 pr-3 text-sm"
          />
        </label>
      </div>

      {error ? (
        <div className="mb-4 flex items-start justify-between gap-3 rounded-lg bg-destructive/10 px-3 py-3 text-sm text-destructive">
          <span className="font-medium">{error}</span>
          <button
            type="button"
            onClick={() => void loadInventory()}
            className="flex-none rounded-md bg-destructive/15 px-2.5 py-1 text-xs font-medium hover:bg-destructive/25"
          >
            Retry
          </button>
        </div>
      ) : null}

      {counts ? (
        <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <StatCard
            label="In stock"
            count={counts.in_stock.count}
            hint={`${counts.in_stock.totalAvailable} available units`}
            tone="in_stock"
          />
          <StatCard
            label="Low stock"
            count={counts.low_stock.count}
            hint="Need attention soon"
            tone="low_stock"
          />
          <StatCard
            label="Out of stock"
            count={counts.out_of_stock.count}
            hint="Need replenishment"
            tone="out_of_stock"
          />
        </div>
      ) : null}

      {lowAlerts.length > 0 ? (
        <div className="mb-4 rounded-2xl bg-amber-50/70 p-3 dark:bg-amber-500/10">
          <div className="flex items-center gap-2">
            <Warning fontSize="small" className="text-amber-600 dark:text-amber-400" />
            <h2 className="text-sm font-semibold text-foreground">
              Stock alerts
            </h2>
            <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-300">
              {lowAlerts.length}
            </span>
          </div>
          <ul className="mt-2 divide-y divide-amber-500/20">
            {lowAlerts.map((alert) => (
              <li
                key={alert._id}
                className="flex items-center justify-between gap-3 py-2 text-sm last:pb-0"
              >
                <span className="min-w-0 truncate text-foreground">{alert.name}</span>
                <span className="flex-none text-xs text-muted-foreground">
                  <span className="font-semibold text-amber-700 dark:text-amber-400">
                    {alert.quantity}
                  </span>{" "}
                  / {alert.lowStockThreshold}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="mb-3 flex flex-wrap items-center gap-2">
        {(
          [
            ["all", "All"],
            ["in_stock", "In stock"],
            ["low_stock", "Low stock"],
            ["out_of_stock", "Out of stock"],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => setFilter(value)}
            className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
              filter === value
                ? "bg-primary text-primary-foreground"
                : "bg-muted/60 text-muted-foreground hover:bg-muted"
            }`}
          >
            {label}
          </button>
        ))}
        <span className="ml-auto text-xs text-muted-foreground">
          {visible.length} product{visible.length === 1 ? "" : "s"}
        </span>
      </div>

      <div className="overflow-hidden rounded-2xl bg-card">
        {visible.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-5 py-14 text-center">
            <SearchOff className="text-muted-foreground" />
            <p className="text-sm font-medium text-foreground">
              {items.length === 0 ? "No products in inventory" : "No products match"}
            </p>
            <p className="text-xs text-muted-foreground">
              {items.length === 0
                ? "Add products to start tracking stock."
                : "Try a different search or filter."}
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-border/60">
            {visible.map((item) => (
              <li key={item.product_id} className="px-3 py-3 sm:px-4">
                <div className="flex flex-wrap items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-medium text-foreground">
                        {item.productName || "Untitled product"}
                      </p>
                      {item.hasVariants ? (
                        <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                          {item.variants.length} variants
                        </span>
                      ) : null}
                      {item.listingCount > 0 ? (
                        <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-medium text-blue-700 dark:bg-blue-500/10 dark:text-blue-400">
                          {item.activeListingCount}/{item.listingCount} offers
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-0.5 truncate font-mono text-[11px] text-muted-foreground">
                      {item.sku || "—"}
                    </p>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      Platform {item.platformStock} ({item.platformAvailable} available)
                      {item.listingCount > 0
                        ? ` · Offers ${item.listingStock} (${item.listingAvailable} available)`
                        : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <p className="text-sm font-semibold text-foreground">
                        {item.availableQuantity} available
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {item.stockQuantity} on hand · threshold {item.lowStockThreshold}
                      </p>
                    </div>
                    <StatusBadge status={item.stockStatus} />
                    <button
                      type="button"
                      onClick={() => openEditor(item)}
                      aria-label={`Edit stock for ${item.productName}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition hover:bg-muted hover:text-foreground"
                    >
                      <Edit fontSize="small" />
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {editing && draft ? (
        <StockEditorModal
          item={editing}
          draft={draft}
          onChange={setDraft}
          onClose={closeEditor}
          onSave={() => void saveDraft()}
          saving={saving}
          error={modalError}
        />
      ) : null}
    </div>
  );
}
