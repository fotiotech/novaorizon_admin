"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Add } from "@mui/icons-material";
import { getAdminSellerStores } from "@/lib/api/seller";

function storeStatus(status: string) {
  if (status === "approved") return "Active";
  if (status === "suspended") return "Suspended";
  if (status === "draft") return "Setup incomplete";
  if (status === "pending") return "Pending";
  if (status === "rejected") return "Needs update";
  return status;
}

export default function SellerStoresPage() {
  const [stores, setStores] = useState<any[]>([]);
  const [status, setStatus] = useState("all");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      setStores(await getAdminSellerStores({ status, search }));
    } catch (error: any) {
      toast.error(error?.response?.data?.error || "Could not load seller stores.");
    } finally {
      setLoading(false);
    }
  }, [status, search]);

  useEffect(() => { void reload(); }, [reload]);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-primary">Marketplace</p>
          <h1 className="mt-2 text-2xl font-semibold sm:text-3xl">Seller stores</h1>
          <p className="mt-2 text-sm text-muted-foreground">Review store details and activity. Suspending a store hides its offers and prevents new listings and orders; existing orders remain available to resolve.</p>
        </div>
        <Link href="/sellers/stores/create" className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground"><Add fontSize="small" /> Create store</Link>
      </header>

      <section className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 sm:flex-row">
        <form
          className="flex min-w-0 flex-1 gap-2"
          onSubmit={(event) => { event.preventDefault(); setSearch(searchInput.trim()); }}
        >
          <input
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            className="min-w-0 flex-1 rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
            placeholder="Search store, owner, email, or phone"
          />
          <button className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">Search</button>
        </form>
        <select
          value={status}
          onChange={(event) => setStatus(event.target.value)}
          className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
          aria-label="Filter store status"
        >
          <option value="all">All stores</option>
          <option value="active">Active</option>
          <option value="draft">Setup incomplete</option>
          <option value="pending">Pending</option>
          <option value="suspended">Suspended</option>
          <option value="rejected">Needs update</option>
        </select>
      </section>

      {loading ? (
        <p className="py-16 text-center text-sm text-muted-foreground">Loading stores…</p>
      ) : stores.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card p-10 text-center text-sm text-muted-foreground">No seller stores match this search.</div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {stores.map((store) => {
            const owner = typeof store.ownerUserId === "object" ? store.ownerUserId : {};
            const listingStats = store.listingStats ?? {};
            const orderStats = store.orderStats ?? {};
            return (
              <Link
                key={store._id}
                href={`/sellers/stores/${encodeURIComponent(store._id)}`}
                className="rounded-2xl border border-border bg-card p-5 shadow-sm transition hover:border-primary/50"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-semibold">{store.businessName}</h2>
                    <p className="mt-1 text-sm text-muted-foreground">{owner.name || store.legalName} · {store.email}</p>
                  </div>
                  <span className={`rounded-full px-3 py-1 text-xs font-semibold ${store.status === "suspended" ? "bg-destructive/10 text-destructive" : store.status === "approved" ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" : "bg-amber-500/10 text-amber-700 dark:text-amber-300"}`}>
                    {storeStatus(store.status)}
                  </span>
                </div>
                <div className="mt-4 grid grid-cols-3 gap-3 border-t border-border pt-4 text-sm">
                  <div><p className="text-muted-foreground">Listings</p><p className="mt-1 font-semibold">{listingStats.activeListingCount ?? 0} active / {listingStats.listingCount ?? 0}</p></div>
                  <div><p className="text-muted-foreground">Orders</p><p className="mt-1 font-semibold">{orderStats.orderCount ?? 0}</p></div>
                  <div><p className="text-muted-foreground">Open</p><p className="mt-1 font-semibold">{orderStats.openOrderCount ?? 0}</p></div>
                </div>
                {store.statusNote && <p className="mt-3 line-clamp-2 text-xs text-muted-foreground">Status note: {store.statusNote}</p>}
              </Link>
            );
          })}
        </div>
      )}
      <p className="text-xs text-muted-foreground">Showing up to 250 stores.</p>
    </div>
  );
}
