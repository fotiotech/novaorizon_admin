"use client";

import { useEffect, useState, type FormEvent } from "react";
import { usePathname, useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { useAuth } from "@/hooks/useAuth";
import {
  createMySellerStore,
  clearSelectedSellerStoreId,
  getMySellerStores,
  getSelectedSellerStoreId,
  isPlatformStoreContext,
  PLATFORM_STORE_CONTEXT,
  setSelectedSellerStoreId,
  setPlatformStoreContext,
} from "@/lib/api/seller";

type StoreSummary = { _id: string; businessName: string; status: string };

function usesStoreContext(pathname: string | null, role?: string) {
  const sharedRoutes = [
    "/dashboard/overview",
    "/catalog/products",
    "/orders/orders",
  ];
  const sharedPrefixes = [
    "/catalog/collections",
    "/marketing/promotions",
    "/channels/store/content/placements",
  ];
  return Boolean(
    (role === "seller" || role === "admin") &&
      (pathname?.startsWith("/seller") || sharedRoutes.includes(pathname ?? "") || sharedPrefixes.some((prefix) => pathname?.startsWith(prefix)) || pathname === "/catalog/products/new" || Boolean(pathname?.startsWith("/catalog/products/edit/") || pathname?.startsWith("/catalog/products/list/") || pathname?.startsWith("/catalog/products/request-edit/"))),
  );
}

export default function SellerStoreSwitcher({ onReady }: { onReady?: () => void }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, refresh } = useAuth();
  const [stores, setStores] = useState<StoreSummary[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [storeName, setStoreName] = useState("");
  const load = async () => {
    let canRenderSellerPage = false;
    setLoading(true);
    try {
      const rows = await getMySellerStores();
      const normalized = rows.map((store: any) => ({
        _id: String(store._id),
        businessName: String(store.businessName || "Store"),
        status: String(store.status || "draft"),
      }));
      setStores(normalized);
      const requestedId = new URLSearchParams(window.location.search).get("storeId");
      const savedId = getSelectedSellerStoreId();
      const keepPlatformWorkspace = user?.role === "admin" && isPlatformStoreContext() && !pathname?.startsWith("/seller/");
      const next = normalized.find((store: StoreSummary) => store._id === requestedId)?._id
        ?? normalized.find((store: StoreSummary) => store._id === savedId)?._id
        ?? (!keepPlatformWorkspace ? normalized[0]?._id : "")
        ?? "";
      setSelectedId(next || (user?.role === "admin" ? PLATFORM_STORE_CONTEXT : ""));
      if (next) setSelectedSellerStoreId(next);
      else if (user?.role === "admin") setPlatformStoreContext();
      else clearSelectedSellerStoreId();
      const selectedStore = normalized.find((store: StoreSummary) => store._id === next);
      if (selectedStore && !["approved", "suspended"].includes(selectedStore.status) && pathname !== "/seller/apply") {
        router.replace(`/seller/apply?storeId=${encodeURIComponent(selectedStore._id)}`);
      } else if (
        selectedStore?.status === "suspended" &&
        pathname === "/catalog/products"
      ) {
        router.replace("/dashboard/overview");
      } else if (selectedStore) {
        canRenderSellerPage = true;
      }
      if (!selectedStore && normalized.length === 0 && pathname !== "/seller/apply") {
        if (user?.role === "admin") {
          setPlatformStoreContext();
          if (pathname?.startsWith("/seller/")) router.replace("/seller/apply");
          else canRenderSellerPage = true;
        } else {
          router.replace("/seller/apply");
        }
      } else if (pathname === "/seller/apply") {
        canRenderSellerPage = true;
      } else if (!selectedStore && user?.role === "admin") {
        canRenderSellerPage = true;
      }
    } catch {
      setStores([]);
      canRenderSellerPage = true;
    } finally {
      setLoading(false);
      if (canRenderSellerPage) onReady?.();
    }
  };

  useEffect(() => {
    if (!usesStoreContext(pathname, user?.role) || !user || !["seller", "admin"].includes(user.role)) return;
    void load();
    // Store list refreshes when the portal route changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, router, user?.id, user?.role, onReady]);

  if (!usesStoreContext(pathname, user?.role) || !user || !["seller", "admin"].includes(user.role)) return null;

  const selectStore = (id: string) => {
    setSelectedId(id);
    if (id === PLATFORM_STORE_CONTEXT) setPlatformStoreContext();
    else if (id) setSelectedSellerStoreId(id);
    else clearSelectedSellerStoreId();
    window.location.reload();
  };

  const createStore = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = storeName.trim();
    if (name.length < 2) return;
    setCreating(true);
    try {
      const store = await createMySellerStore(name);
      const id = String(store._id);
      setSelectedSellerStoreId(id);
      await refresh();
      router.push(`/seller/apply?storeId=${encodeURIComponent(id)}`);
    } catch (error: any) {
      toast.error(error?.response?.data?.error || "Could not create the store.");
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="border-b border-border bg-card/80 px-4 py-3 sm:px-6">
      <div className="mx-auto flex w-full max-w-[1600px] flex-wrap items-center gap-3">
        <label className="flex min-w-0 flex-1 items-center gap-3 sm:flex-none">
          <span className="shrink-0 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Store</span>
          <select
            aria-label="Active store"
            value={selectedId}
            disabled={loading || stores.length === 0}
            onChange={(event) => selectStore(event.target.value)}
            className="min-w-0 max-w-full rounded-lg border border-border bg-background px-3 py-2 text-sm font-medium text-foreground sm:min-w-56"
          >
            {user?.role === "admin" && <option value={PLATFORM_STORE_CONTEXT}>Platform workspace</option>}
            {stores.length === 0 ? <option value="">No stores yet</option> : stores.map((store) => (
              <option value={store._id} key={store._id}>
                {store.businessName}{store.status === "draft" ? " · Setup incomplete" : store.status === "suspended" ? " · Suspended" : ""}
              </option>
            ))}
          </select>
          {selectedId && selectedId !== PLATFORM_STORE_CONTEXT && !["approved", "suspended"].includes(stores.find((store) => store._id === selectedId)?.status ?? "") && (
            <button type="button" onClick={() => router.push(`/seller/apply?storeId=${encodeURIComponent(selectedId)}`)} className="shrink-0 text-sm font-semibold text-primary hover:underline">Complete setup</button>
          )}
        </label>

        <form onSubmit={createStore} className="flex w-full gap-2 sm:ml-auto sm:w-auto">
          <input
            aria-label="New store name"
            value={storeName}
            onChange={(event) => setStoreName(event.target.value)}
            placeholder="New store name"
            minLength={2}
            maxLength={120}
            required
            className="min-w-0 flex-1 rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground sm:w-48"
          />
          <button type="submit" disabled={creating} className="shrink-0 rounded-lg bg-primary px-3.5 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-60">
            {creating ? "Creating…" : "Add store"}
          </button>
        </form>
      </div>
    </div>
  );
}
