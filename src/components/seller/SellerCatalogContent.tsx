"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import toast from "react-hot-toast";
import {
  getSellerBrandRequests,
  getSellerListings,
  requestSellerBrand,
  searchSellerCatalog,
  updateSellerListing,
} from "@/lib/api/seller";

const inputClass =
  "w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-primary";

function productCode(product: any) {
  return product?.productCode?.value ?? product?.normalizedBarcode ??
    product?.variants?.find((variant: any) => variant.productCode?.value)?.productCode?.value ?? "";
}

export default function SellerCatalogContent() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [listings, setListings] = useState<any[]>([]);
  const [brandRequests, setBrandRequests] = useState<any[]>([]);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<any[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [savingBrandRequest, setSavingBrandRequest] = useState(false);
  const [brandDraft, setBrandDraft] = useState({
    brandName: "",
    website: "",
    evidenceUrl: "",
    message: "",
  });

  const reload = useCallback(async () => {
    const [nextListings, nextRequests] = await Promise.all([
      getSellerListings(),
      getSellerBrandRequests(),
    ]);
    setListings(nextListings);
    setBrandRequests(nextRequests);
  }, []);

  useEffect(() => {
    reload()
      .catch(() => toast.error("Could not load the seller catalog."))
      .finally(() => setLoading(false));
  }, [reload]);

  const search = async (event: FormEvent) => {
    event.preventDefault();
    const term = query.trim();
    if (term.length < 2) {
      toast.error("Enter at least two characters to search.");
      return;
    }
    setSearching(true);
    try {
      setResults(await searchSellerCatalog(term));
    } catch (error: any) {
      toast.error(error?.response?.data?.error || "Catalog search failed.");
    } finally {
      setSearching(false);
    }
  };

  const toggleListing = async (listing: any) => {
    try {
      await updateSellerListing(String(listing._id), { isActive: !listing.isActive });
      await reload();
      toast.success(listing.isActive ? "Listing paused." : "Listing resumed.");
    } catch (error: any) {
      toast.error(error?.response?.data?.error || "Could not update this listing.");
    }
  };

  const submitBrandRequest = async (event: FormEvent) => {
    event.preventDefault();
    setSavingBrandRequest(true);
    try {
      const result = await requestSellerBrand(brandDraft);
      toast.success(result?.alreadyExists
        ? `“${result.brand?.name || brandDraft.brandName}” is already approved.`
        : "Brand request sent for review.");
      setBrandDraft({ brandName: "", website: "", evidenceUrl: "", message: "" });
      await reload();
    } catch (error: any) {
      toast.error(error?.response?.data?.error || "Could not submit the brand request.");
    } finally {
      setSavingBrandRequest(false);
    }
  };

  if (loading) {
    return <p className="py-20 text-center text-sm text-muted-foreground">Loading catalog…</p>;
  }

  return (
    <div className="space-y-7">
      <header>
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">Catalog</p>
        <h1 className="mt-2 text-2xl font-semibold sm:text-3xl">Products &amp; your offers</h1>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">
          Find a shared product by name, product code, MPN, or model to add your store offer. Product details (name, brand, category, images, category product properties) are managed in the shared admin product form; Your offer only uses the category properties marked as offer fields.
        </p>
      </header>

      <section className="rounded-2xl border border-border bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold">Find a catalog product</h2>
            <p className="mt-1 text-xs text-muted-foreground">Products created by your store are included in these results.</p>
          </div>
          <Link
            href="/catalog/products/new"
            className="rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
          >
            Create product
          </Link>
        </div>
        <form onSubmit={search} className="mt-4 flex flex-col gap-2 sm:flex-row">
          <input
            className={inputClass}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Product name, barcode, SKU, MPN, or model"
            aria-label="Search catalog products"
          />
          <button
            disabled={searching || query.trim().length < 2}
            className="shrink-0 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50"
          >
            {searching ? "Searching…" : "Search catalog"}
          </button>
        </form>

        {results && (
          <div className="mt-5 space-y-3">
            {results.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border px-4 py-8 text-center">
                <p className="text-sm font-medium">No matching product found</p>
                <p className="mt-1 text-xs text-muted-foreground">Create it in the rich product form, then add your store’s offer.</p>
                <button
                  type="button"
                  onClick={() => router.push("/catalog/products/new")}
                  className="mt-4 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
                >
                  Create this product
                </button>
              </div>
            ) : results.map((entry: any) => {
              const product = entry.product;
              const code = productCode(product);
              const reviewStatus = String(product.reviewStatus ?? "approved");
              const awaitingApproval = reviewStatus === "pending_review";
              const editRequested = reviewStatus === "changes_requested" && entry.createdByCurrentStore;
              const sharedEditStatus = String(entry.editRequest?.status ?? "");
              return (
                <article key={product._id} className="flex flex-col gap-4 rounded-xl border border-border p-4 sm:flex-row sm:items-center">
                  {product.images?.[0] ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={product.images[0]} alt="" className="h-16 w-16 rounded-lg object-cover" />
                  ) : (
                    <div className="grid h-16 w-16 shrink-0 place-items-center rounded-lg bg-muted text-xs text-muted-foreground">Product</div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-medium">{product.name || "Unnamed product"}</h3>
                      {entry.createdByCurrentStore && <span className="rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-medium text-primary">Created by your store</span>}
                      {entry.alreadyListed && <span className="rounded-full bg-muted px-2.5 py-1 text-[11px] font-medium">Your listing</span>}
                      {awaitingApproval && <span className="rounded-full bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-700">Awaiting approval</span>}
                      {editRequested && <span className="rounded-full bg-orange-500/10 px-2.5 py-1 text-[11px] font-medium text-orange-700">Changes requested</span>}
                      {sharedEditStatus === "pending_review" && <span className="rounded-full bg-blue-500/10 px-2.5 py-1 text-[11px] font-medium text-blue-700">Edit request pending</span>}
                      {sharedEditStatus === "changes_requested" && <span className="rounded-full bg-orange-500/10 px-2.5 py-1 text-[11px] font-medium text-orange-700">Admin requested changes</span>}
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {[product.brand?.name ?? product.brandName, product.categoryId?.name ?? product.categoryName, code ? `Code ${code}` : null].filter(Boolean).join(" · ") || "Shared catalog product"}
                    </p>
                    {editRequested && product.reviewNote && <p className="mt-2 text-xs text-orange-800">Admin note: {product.reviewNote}</p>}
                    {sharedEditStatus === "changes_requested" && entry.editRequest?.reviewNote && <p className="mt-2 text-xs text-orange-800">Admin note: {entry.editRequest.reviewNote}</p>}
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    {!entry.createdByCurrentStore && <button
                      type="button"
                      disabled={sharedEditStatus === "pending_review"}
                      onClick={() => router.push(`/catalog/products/request-edit/${encodeURIComponent(String(product._id))}`)}
                      className="rounded-lg border border-border px-3 py-2.5 text-sm font-medium hover:bg-muted disabled:cursor-not-allowed disabled:opacity-55"
                    >
                      {sharedEditStatus === "pending_review" ? "Edit request pending" : sharedEditStatus === "changes_requested" ? "Revise edit request" : "Suggest an edit"}
                    </button>}
                    <button
                      type="button"
                      disabled={(awaitingApproval && !entry.createdByCurrentStore) || (!entry.canList && !editRequested)}
                      onClick={() => router.push(editRequested
                        ? `/catalog/products/edit/${encodeURIComponent(String(product._id))}`
                        : `/catalog/products/list/${encodeURIComponent(String(product._id))}`)}
                      className="rounded-lg border border-border px-4 py-2.5 text-sm font-medium hover:bg-muted disabled:cursor-not-allowed disabled:opacity-55"
                    >
                      {editRequested
                        ? "Update product details"
                        : awaitingApproval && entry.createdByCurrentStore
                          ? entry.alreadyListed
                            ? "Manage your offer"
                            : "Add your offer"
                          : awaitingApproval
                            ? "Awaiting approval"
                            : !entry.canList
                              ? "Product unavailable"
                              : entry.alreadyListed
                                ? "Manage your offer"
                                : "List this product"}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-border bg-card p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-semibold">Your listings</h2>
          <span className="text-sm text-muted-foreground">{listings.length}</span>
        </div>
        {listings.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">No listings yet. Find a product or create one to get started.</p>
        ) : (
          <div className="mt-3 divide-y divide-border">
            {listings.map((listing: any) => {
              const product = listing.productId;
              const reviewStatus = String(product?.reviewStatus ?? "approved");
              const awaitingApproval = reviewStatus === "pending_review";
              const editRequested = reviewStatus === "changes_requested" && listing.createdByCurrentStore;
              return (
                <div key={listing._id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium">{product?.name ?? "Catalog product"}</p>
                      {listing.createdByCurrentStore && <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary">Created by your store</span>}
                      {awaitingApproval && <span className="rounded-full bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-700">Awaiting approval</span>}
                      {editRequested && <span className="rounded-full bg-orange-500/10 px-2 py-0.5 text-[10px] font-medium text-orange-700">Changes requested</span>}
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {listing.variants?.length
                        ? `${listing.variants.filter((variant: any) => variant.isActive !== false).length} variant offer(s)`
                        : `${listing.price} CFA · ${Math.max(0, listing.quantity - listing.reserved)} in stock`}
                      {listing.isActive ? " · Active" : " · Paused"}
                    </p>
                    {editRequested && product?.reviewNote && <p className="mt-1 text-xs text-orange-800">Admin note: {product.reviewNote}</p>}
                  </div>
                  <div className="flex gap-2">
                    {product?._id && <button type="button" disabled={(awaitingApproval && !listing.createdByCurrentStore) || (product.status !== "active" && !(listing.createdByCurrentStore && awaitingApproval) && !editRequested)} onClick={() => router.push(editRequested ? `/catalog/products/edit/${encodeURIComponent(String(product._id))}` : `/catalog/products/list/${encodeURIComponent(String(product._id))}`)} className="rounded-lg border border-border px-3 py-2 text-xs font-medium hover:bg-muted disabled:cursor-not-allowed disabled:opacity-55">{editRequested ? "Update product details" : awaitingApproval && !listing.createdByCurrentStore ? "Awaiting approval" : product.status !== "active" && !(listing.createdByCurrentStore && awaitingApproval) ? "Product unavailable" : "Manage offer"}</button>}
                    {!awaitingApproval && !editRequested && product?.status === "active" && <button type="button" onClick={() => void toggleListing(listing)} className="rounded-lg border border-border px-3 py-2 text-xs font-medium hover:bg-muted">{listing.isActive ? "Pause" : "Resume"}</button>}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-border bg-card p-5">
        <h2 className="font-semibold">Request a brand</h2>
        <p className="mt-1 text-sm text-muted-foreground">Request approval for a brand that is not in the shared catalog yet.</p>
        <form onSubmit={submitBrandRequest} className="mt-4 grid gap-3 sm:grid-cols-2">
          <input className={inputClass} required placeholder="Brand name" value={brandDraft.brandName} onChange={(event) => setBrandDraft({ ...brandDraft, brandName: event.target.value })} />
          <input className={inputClass} type="url" placeholder="Brand website" value={brandDraft.website} onChange={(event) => setBrandDraft({ ...brandDraft, website: event.target.value })} />
          <input className={inputClass} type="url" placeholder="Evidence URL (optional)" value={brandDraft.evidenceUrl} onChange={(event) => setBrandDraft({ ...brandDraft, evidenceUrl: event.target.value })} />
          <textarea className={inputClass} rows={2} placeholder="Additional information (optional)" value={brandDraft.message} onChange={(event) => setBrandDraft({ ...brandDraft, message: event.target.value })} />
          <button disabled={savingBrandRequest} className="w-fit rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50">{savingBrandRequest ? "Sending…" : "Send brand request"}</button>
        </form>
        {brandRequests.length > 0 && <ul className="mt-4 space-y-2 text-sm">{brandRequests.map((request: any) => <li key={request._id} className="flex justify-between gap-3 rounded-lg bg-muted/30 px-3 py-2"><span>{request.brandName}</span><span className="text-muted-foreground">{request.status}</span></li>)}</ul>}
      </section>
    </div>
  );
}
