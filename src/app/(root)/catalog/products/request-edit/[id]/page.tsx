"use client";

import { CircularProgress } from "@mui/material";
import { useParams } from "next/navigation";
import ProductForm from "@/app/(root)/catalog/products/component/ProductForm";
import { useAuth } from "@/hooks/useAuth";
import { useSellerStoreWorkspace } from "@/hooks/useSellerStoreWorkspace";

export default function RequestProductEditPage() {
  const { id } = useParams<{ id: string }>();
  const { user, loading } = useAuth();
  const storeWorkspace = useSellerStoreWorkspace(user?.role);

  if (loading || storeWorkspace === null) {
    return <div className="flex min-h-[300px] items-center justify-center"><CircularProgress /></div>;
  }
  if (!storeWorkspace) {
    return <div className="mx-auto max-w-2xl rounded-xl border border-border bg-card p-5 text-sm text-muted-foreground">Select one of your stores before suggesting a catalog correction.</div>;
  }
  return <ProductForm productId={id} sellerEditRequestMode />;
}
