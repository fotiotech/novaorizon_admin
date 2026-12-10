"use client";

import { useEffect, useState } from "react";
import { getSelectedSellerStoreId } from "@/lib/store-context";

/**
 * Sellers always work in their store. Admins work in a store only while a
 * store is selected; the platform workspace remains available on shared routes.
 */
export function useSellerStoreWorkspace(role?: string): boolean | null {
  const [isStoreWorkspace, setIsStoreWorkspace] = useState<boolean | null>(
    role === "seller" ? true : role === "admin" ? null : false,
  );

  useEffect(() => {
    if (role === "seller") {
      setIsStoreWorkspace(true);
      return;
    }
    if (role === "admin") {
      setIsStoreWorkspace(Boolean(getSelectedSellerStoreId()));
      return;
    }
    setIsStoreWorkspace(false);
  }, [role]);

  return isStoreWorkspace;
}
