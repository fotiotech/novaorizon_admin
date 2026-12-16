"use client";

import { CircularProgress } from "@mui/material";
import SellerOfferForm from "@/app/(root)/catalog/products/component/SellerOfferForm";
import { useAuth } from "@/hooks/useAuth";
import { useParams } from "next/navigation";
import { useSellerStoreWorkspace } from "@/hooks/useSellerStoreWorkspace";

export default function ListCatalogProductPage() {
  const { id } = useParams<{ id: string }>();
  const { user, loading } = useAuth();
  const storeWorkspace = useSellerStoreWorkspace(user?.role);

  if (loading || storeWorkspace === null) {
    return (
      <div className="flex min-h-[300px] items-center justify-center">
        <CircularProgress />
      </div>
    );
  }

  if (!storeWorkspace) {
    return (
      <div className="mx-auto max-w-2xl rounded-xl border border-border bg-card p-5 text-sm text-muted-foreground">
        Select one of your stores to manage its offer for this product.
      </div>
    );
  }

  return <SellerOfferForm productId={id} />;
}
