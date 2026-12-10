"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  getMySellerStores,
  getSelectedSellerStoreId,
  getSellerListings,
  getSellerOrders,
  setSelectedSellerStoreId,
} from "@/lib/api/seller";

type SellerSummary = {
  storeName: string;
  storeStatus: string;
  activeListings: number;
  orderCount: number;
  openOrders: number;
  recentOrders: any[];
};

function statusLabel(value: unknown) {
  return String(value ?? "pending")
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export default function SellerDashboardContent() {
  const [summary, setSummary] = useState<SellerSummary | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const stores = await getMySellerStores();
      const selectedId = getSelectedSellerStoreId();
      const store =
        stores.find((item: any) => String(item._id) === selectedId) ??
        stores.find((item: any) => item.status === "approved") ??
        stores[0];

      if (!store) {
        setSummary({
          storeName: "Your store",
          storeStatus: "not_created",
          activeListings: 0,
          orderCount: 0,
          openOrders: 0,
          recentOrders: [],
        });
        return;
      }

      const storeId = String(store._id);
      if (selectedId !== storeId) setSelectedSellerStoreId(storeId);
      const storeStatus = String(store.status ?? "draft");
      if (!['approved', 'suspended'].includes(storeStatus)) {
        setSummary({
          storeName: String(store.businessName ?? "Your store"),
          storeStatus,
          activeListings: 0,
          orderCount: 0,
          openOrders: 0,
          recentOrders: [],
        });
        return;
      }

      const ordersPromise = getSellerOrders();
      const [listings, orders] = storeStatus === "suspended"
        ? [[], await ordersPromise]
        : await Promise.all([getSellerListings(), ordersPromise]);
      const sellerOrders = Array.isArray(orders) ? orders : [];
      setSummary({
        storeName: String(store.businessName ?? "Your store"),
        storeStatus,
        activeListings: (Array.isArray(listings) ? listings : []).filter(
          (listing: any) => listing.isActive === true && listing.productId?.status === "active",
        ).length,
        orderCount: sellerOrders.length,
        openOrders: sellerOrders.filter((order: any) =>
          !["delivered", "cancelled"].includes(
            String(order.fulfillment?.status ?? ""),
          ),
        ).length,
        recentOrders: sellerOrders.slice(0, 5),
      });
    } catch (cause: any) {
      setError(
        cause?.response?.data?.error || "Could not load your store overview.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading && !summary) {
    return <div className="py-20 text-center text-sm text-muted-foreground">Loading your dashboard…</div>;
  }

  if (error && !summary) {
    return (
      <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-5">
        <p className="text-sm text-destructive">{error}</p>
        <button onClick={() => void load()} className="mt-3 text-sm font-semibold text-primary">Try again</button>
      </div>
    );
  }

  const data = summary!;
  const setupIncomplete = !["approved", "suspended"].includes(data.storeStatus);
  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">Store overview</p>
        <h1 className="mt-2 text-2xl font-semibold sm:text-3xl">{data.storeName}</h1>
        <p className="mt-2 text-sm text-muted-foreground">Track your listings and fulfillments for the selected store.</p>
      </header>

      {setupIncomplete && (
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-primary/20 bg-primary/5 p-5">
          <div>
            <h2 className="font-semibold">Finish setting up your store</h2>
            <p className="mt-1 text-sm text-muted-foreground">Complete your business and delivery details to start listing products.</p>
          </div>
          <Link href="/seller/apply" className="rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground">Continue setup</Link>
        </section>
      )}

      {data.storeStatus === "suspended" && (
        <section className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-5">
          <h2 className="font-semibold">Store suspended</h2>
          <p className="mt-1 text-sm text-muted-foreground">Catalog changes and new orders are paused. You can still review and resolve existing store orders.</p>
          <Link href="/orders/orders" className="mt-3 inline-flex text-sm font-semibold text-primary hover:underline">Review orders</Link>
        </section>
      )}

      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

      <section className="grid gap-3 sm:grid-cols-3">
        {[
          { label: "Active listings", value: data.activeListings, href: "/catalog/products" },
          { label: "Store orders", value: data.orderCount, href: "/orders/orders" },
          { label: "Open fulfillments", value: data.openOrders, href: "/orders/orders" },
        ].map((metric) => (
          <Link key={metric.label} href={metric.href} className="rounded-xl border border-border bg-card p-5 transition hover:border-primary/40">
            <p className="text-sm text-muted-foreground">{metric.label}</p>
            <p className="mt-2 text-3xl font-semibold tabular-nums">{metric.value}</p>
          </Link>
        ))}
      </section>

      <section className="rounded-xl border border-border bg-card">
        <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
          <div>
            <h2 className="font-semibold">Recent orders</h2>
            <p className="mt-1 text-xs text-muted-foreground">Orders assigned to this store.</p>
          </div>
          <Link href="/orders/orders" className="text-sm font-semibold text-primary hover:underline">View all</Link>
        </div>
        {data.recentOrders.length === 0 ? (
          <p className="p-5 text-sm text-muted-foreground">New orders will appear here.</p>
        ) : (
          <ul className="divide-y divide-border">
            {data.recentOrders.map((order: any, index: number) => (
              <li key={`${order.orderNumber}-${order.fulfillment?.id ?? index}`} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                <div>
                  <p className="text-sm font-medium">Order {order.orderNumber}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{order.customer?.firstName} {order.customer?.lastName}</p>
                </div>
                <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-medium">{statusLabel(order.fulfillment?.status)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {data.storeStatus !== "suspended" && (
        <div className="flex flex-wrap gap-3">
          <Link href="/catalog/products" className="rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground">Manage catalog</Link>
          <Link href="/seller/payments" className="rounded-lg border border-border bg-card px-4 py-2.5 text-sm font-semibold">Payout settings</Link>
        </div>
      )}
    </div>
  );
}
