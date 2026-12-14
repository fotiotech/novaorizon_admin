// components/AdminLayout.tsx
"use client";

import React, { ReactNode, useCallback, useEffect, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import AdminSideBar from "./AdminSideBar";
import AdminTopBar from "./AdminTopBar";
import SellerStoreSwitcher from "./seller/SellerStoreSwitcher";
import { usePathname } from "next/navigation";

interface AdminLayoutProps {
  children: ReactNode;
}

const AdminLayout = ({ children }: AdminLayoutProps) => {
  const [sideBarToggle, setSideBarToggle] = useState(false);
  const [screenSize, setScreenSize] = useState(0);
  // `loading` is true until the first `/auth/me` resolves — same
  // semantics as NextAuth's `status === "loading"`, but cookie-based.
  const { loading, user } = useAuth();
  const pathname = usePathname();
  const [sellerPortalReady, setSellerPortalReady] = useState(false);
  const isSharedStoreRoute = [
    "/dashboard/overview",
    "/catalog/products",
    "/orders/orders",
  ].includes(pathname ?? "") || pathname === "/catalog/products/new" || Boolean(
    pathname?.startsWith("/catalog/products/edit/") ||
      pathname?.startsWith("/catalog/products/list/") ||
      pathname?.startsWith("/catalog/products/request-edit/") ||
      pathname?.startsWith("/catalog/collections") ||
      pathname?.startsWith("/marketing/promotions") ||
      pathname?.startsWith("/channels/store/content/placements"),
  );
  const hasStoreContext = Boolean(
    pathname?.startsWith("/seller") ||
      ((user?.role === "seller" || user?.role === "admin") && isSharedStoreRoute),
  );
  const needsStoreContext = Boolean(
    hasStoreContext && (user?.role === "seller" || user?.role === "admin"),
  );
  const markSellerPortalReady = useCallback(() => setSellerPortalReady(true), []);

  useEffect(() => {
    const handleResize = () => setScreenSize(window.innerWidth);
    window.addEventListener("resize", handleResize);
    handleResize();
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  useEffect(() => {
    setSellerPortalReady(!needsStoreContext);
  }, [needsStoreContext]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="text-center">
          <div className="mx-auto h-12 w-12 animate-spin rounded-full border-b-2 border-primary" />
          <p className="mt-4 text-muted-foreground">Loading novaorizon...</p>
        </div>
      </div>
    );
  }

  // Customers may complete seller setup, but must not see admin navigation.
  if (user?.role === "customer") {
    return <main className="min-h-screen bg-background px-4 py-8 text-foreground">{children}</main>;
  }

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      <AdminSideBar
        sideBarToggle={sideBarToggle}
        setSideBarToggle={setSideBarToggle}
        screenSize={screenSize}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <AdminTopBar
          sideBarToggle={sideBarToggle}
          setSideBarToggle={setSideBarToggle}
          screenSize={screenSize}
        />

        {hasStoreContext && <SellerStoreSwitcher onReady={markSellerPortalReady} />}

        <main className="admin-page-shell flex-1">
          <div className="mx-auto w-full max-w-[1600px]">
            {needsStoreContext && !sellerPortalReady
              ? <div className="py-16 text-center text-sm text-muted-foreground">Loading your stores…</div>
              : children}
          </div>
        </main>
      </div>
    </div>
  );
};

export default AdminLayout;
