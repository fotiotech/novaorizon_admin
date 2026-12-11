"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircleOutline, EditNote, Inventory2 } from "@mui/icons-material";
import toast from "react-hot-toast";
import {
  getProductReviewQueue,
  getSellerProductEditRequests,
  reviewSellerProduct,
  reviewSellerProductEditRequest,
  type ApiProduct,
  type ProductEditRequest,
} from "@/lib/api/product";

const excludedKeys = new Set([
  "_id", "__v", "name", "name_autocomplete", "sku", "slug", "categoryId", "brand",
  "createdBySellerId", "createdAt", "updatedAt", "status", "reviewStatus", "reviewNote",
  "reviewedBy", "reviewedAt", "images", "variants", "variantThemes", "variantValues",
  "productCode", "normalizedBarcode", "hasVariants", "price", "listPrice", "quantity",
  "lowStockThreshold", "relatedProducts", "offerIds", "promotionIds", "reviewsRatings", "stats", "embedding",
  "embeddingText", "embeddingModel", "embeddedAt",
]);

function displayLabel(value: string) {
  return value.replace(/([A-Z])/g, " $1").replaceAll("_", " ").replace(/^./, (letter) => letter.toUpperCase());
}

function displayValue(value: unknown): string {
  if (Array.isArray(value)) return value.map(displayValue).filter(Boolean).join(", ");
  if (value && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    if ("name" in obj) return displayValue(obj.name);
    if ("value" in obj) return displayValue(obj.value);
    return Object.entries(obj).map(([key, item]) => `${displayLabel(key)}: ${displayValue(item)}`).filter(Boolean).join(" · ");
  }
  if (value === null || value === undefined || value === "") return "";
  return String(value);
}

export default function ProductReviewQueuePage() {
  const [products, setProducts] = useState<ApiProduct[]>([]);
  const [editRequests, setEditRequests] = useState<ProductEditRequest[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [nextProducts, nextEditRequests] = await Promise.all([
        getProductReviewQueue(),
        getSellerProductEditRequests(),
      ]);
      setProducts(nextProducts);
      setEditRequests(nextEditRequests);
    } catch (error: any) {
      toast.error(error?.response?.data?.error || "Could not load product review requests.");
    } finally {
      setLoading(false);
    }
  }, []);

  const reviewEditRequest = async (request: ProductEditRequest, action: "approve" | "request_edits") => {
    const id = String(request._id);
    const note = (notes[id] ?? "").trim();
    if (action === "request_edits" && note.length < 3) {
      toast.error("Add a note describing what the store should change.");
      return;
    }
    setBusyId(id);
    try {
      const result = await reviewSellerProductEditRequest(id, action, note);
      if (!result.success) throw new Error(result.error || "Could not update this edit request.");
      toast.success(action === "approve" ? "Shared product updated." : "Edit request returned to the store.");
      setEditRequests((current) => current.filter((row) => row._id !== request._id));
    } catch (error: any) {
      toast.error(error?.message || "Could not update this edit request.");
    } finally {
      setBusyId("");
    }
  };

  useEffect(() => { void load(); }, [load]);

  const review = async (product: ApiProduct, action: "approve" | "request_edits") => {
    const id = String(product._id);
    const note = (notes[id] ?? "").trim();
    if (action === "request_edits" && note.length < 3) {
      toast.error("Add a note describing what the store should change.");
      return;
    }
    setBusyId(id);
    try {
      const result = await reviewSellerProduct(id, action, note);
      if (!result.success) throw new Error(result.error || "Could not update this review.");
      toast.success(action === "approve" ? "Product approved and published." : "Edit request sent to the store.");
      setProducts((current) => current.filter((row) => row._id !== product._id));
    } catch (error: any) {
      toast.error(error?.message || "Could not update this review.");
    } finally {
      setBusyId("");
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">Catalog moderation</p>
        <h1 className="mt-2 text-2xl font-semibold">Product review</h1>
        <p className="mt-2 text-sm text-muted-foreground">Approve new products before publication, or review a store’s suggested corrections to an existing shared product.</p>
      </header>

      {loading ? (
        <p className="py-16 text-center text-sm text-muted-foreground">Loading review requests…</p>
      ) : products.length === 0 ? (
        <section className="rounded-2xl border border-dashed border-border bg-card px-6 py-14 text-center">
          <CheckCircleOutline className="text-emerald-600" />
          <h2 className="mt-3 font-semibold">No products awaiting review</h2>
          <p className="mt-1 text-sm text-muted-foreground">New products submitted by stores will appear here.</p>
        </section>
      ) : (
        <div className="space-y-4">
          {products.map((product) => {
            const id = String(product._id);
            const store = product.createdBySellerId as any;
            const category = product.categoryId as any;
            const brand = product.brand as any;
            const code = product.productCode as any;
            const attributes = Object.entries(product)
              .filter(([key]) => !excludedKeys.has(key))
              .map(([key, value]) => [displayLabel(key), displayValue(value)] as const)
              .filter(([, value]) => value)
              .slice(0, 16);

            return (
              <article key={id} className="overflow-hidden rounded-2xl border border-border bg-card">
                <div className="flex flex-col gap-4 p-5 sm:flex-row">
                  {product.images?.[0] ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={product.images[0]} alt="" className="h-24 w-24 rounded-xl object-cover" />
                  ) : (
                    <div className="grid h-24 w-24 shrink-0 place-items-center rounded-xl bg-muted text-muted-foreground"><Inventory2 /></div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-semibold">{product.name || "Unnamed product"}</h2>
                      <span className="rounded-full bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-700">Awaiting approval</span>
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {[brand?.name, category?.name, code?.value ? `${code.type ?? "Code"} ${code.value}` : null].filter(Boolean).join(" · ")}
                    </p>
                    <p className="mt-2 text-xs text-muted-foreground">Submitted by {store?.businessName || "Unknown store"} · {product.createdAt ? new Date(product.createdAt).toLocaleDateString() : ""}</p>
                    {product.shortDescription && <p className="mt-3 text-sm">{product.shortDescription}</p>}
                  </div>
                </div>

                {attributes.length > 0 && (
                  <dl className="grid gap-3 border-t border-border bg-muted/20 px-5 py-4 sm:grid-cols-2 lg:grid-cols-3">
                    {attributes.map(([label, value]) => <div key={label}><dt className="text-[11px] font-medium text-muted-foreground">{label}</dt><dd className="mt-0.5 break-words text-sm">{value}</dd></div>)}
                  </dl>
                )}
                {product.description && <p className="border-t border-border px-5 py-4 text-sm leading-6 text-muted-foreground">{product.description}</p>}
                {Array.isArray(product.variants) && product.variants.length > 0 && (
                  <p className="border-t border-border px-5 py-3 text-sm text-muted-foreground">{product.variants.length} master variant{product.variants.length === 1 ? "" : "s"}</p>
                )}

                <div className="space-y-3 border-t border-border bg-muted/20 p-5">
                  <label className="block text-xs font-medium text-muted-foreground" htmlFor={`review-note-${id}`}>Edit request note</label>
                  <textarea
                    id={`review-note-${id}`}
                    rows={2}
                    maxLength={2000}
                    value={notes[id] ?? ""}
                    onChange={(event) => setNotes((current) => ({ ...current, [id]: event.target.value }))}
                    placeholder="Describe the specific changes the store should make…"
                    className="w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-primary"
                  />
                  <div className="flex flex-wrap justify-end gap-2">
                    <button type="button" disabled={busyId === id} onClick={() => void review(product, "request_edits")} className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3.5 py-2 text-sm font-medium hover:bg-muted disabled:opacity-50"><EditNote fontSize="small" /> Request edits</button>
                    <button type="button" disabled={busyId === id} onClick={() => void review(product, "approve")} className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50">{busyId === id ? "Saving…" : "Approve product"}</button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <section className="space-y-4 border-t border-border pt-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-primary">Shared catalog corrections</p>
          <h2 className="mt-1 text-xl font-semibold">Seller edit requests</h2>
        </div>
        {!loading && editRequests.length === 0 ? (
          <section className="rounded-2xl border border-dashed border-border bg-card px-6 py-10 text-center">
            <h3 className="font-semibold">No product edit requests</h3>
            <p className="mt-1 text-sm text-muted-foreground">Suggested corrections from stores will appear here.</p>
          </section>
        ) : (
          <div className="space-y-4">
            {editRequests.map((request) => {
              const id = String(request._id);
              const product = request.productId as ApiProduct;
              const store = request.sellerId as any;
              const changes = Object.entries(request.changes ?? {});
              return (
                <article key={id} className="overflow-hidden rounded-2xl border border-border bg-card">
                  <div className="flex flex-col gap-4 p-5 sm:flex-row">
                    {product?.images?.[0] ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={product.images[0]} alt="" className="h-20 w-20 rounded-xl object-cover" />
                    ) : (
                      <div className="grid h-20 w-20 shrink-0 place-items-center rounded-xl bg-muted text-muted-foreground"><Inventory2 /></div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-lg font-semibold">{product?.name || "Shared product"}</h3>
                        <span className="rounded-full bg-blue-500/10 px-2.5 py-1 text-[11px] font-medium text-blue-700">Suggested correction</span>
                      </div>
                      <p className="mt-1 text-sm text-muted-foreground">Submitted by {store?.businessName || "Unknown store"} · {request.createdAt ? new Date(request.createdAt).toLocaleDateString() : ""}</p>
                    </div>
                  </div>

                  <div className="divide-y divide-border border-t border-border">
                    {changes.map(([key, value]) => {
                      let currentValue = (product as any)?.[key];
                      if ((key === "type" || key === "value") && (product as any)?.productCode) {
                        currentValue = (product as any).productCode[key];
                      }
                      return (
                        <div key={key} className="grid gap-2 px-5 py-3 sm:grid-cols-[150px_1fr_1fr] sm:gap-4">
                          <p className="text-sm font-medium">{displayLabel(key)}</p>
                          <div><p className="text-[11px] font-medium text-muted-foreground">Current</p><p className="mt-1 break-words text-sm">{displayValue(currentValue) || "—"}</p></div>
                          <div><p className="text-[11px] font-medium text-muted-foreground">Proposed</p><p className="mt-1 break-words text-sm">{displayValue(value) || "—"}</p></div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="space-y-3 border-t border-border bg-muted/20 p-5">
                    <label className="block text-xs font-medium text-muted-foreground" htmlFor={`edit-request-note-${id}`}>Request clarification or changes</label>
                    <textarea
                      id={`edit-request-note-${id}`}
                      rows={2}
                      maxLength={2000}
                      value={notes[id] ?? ""}
                      onChange={(event) => setNotes((current) => ({ ...current, [id]: event.target.value }))}
                      placeholder="Explain what the store should revise…"
                      className="w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-primary"
                    />
                    <div className="flex flex-wrap justify-end gap-2">
                      <button type="button" disabled={busyId === id} onClick={() => void reviewEditRequest(request, "request_edits")} className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3.5 py-2 text-sm font-medium hover:bg-muted disabled:opacity-50"><EditNote fontSize="small" /> Request edits</button>
                      <button type="button" disabled={busyId === id} onClick={() => void reviewEditRequest(request, "approve")} className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50">{busyId === id ? "Saving…" : "Approve and apply"}</button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
