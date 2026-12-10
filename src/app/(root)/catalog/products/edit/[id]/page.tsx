// app/catalog/products/edit/[id]/page.tsx
"use client";

import { useParams } from "next/navigation";
import ProductForm from "@/app/(root)/catalog/products/component/ProductForm";
import { useAuth } from "@/hooks/useAuth";
import { useSellerStoreWorkspace } from "@/hooks/useSellerStoreWorkspace";
import { CircularProgress } from "@mui/material";

export default function EditProductPage() {
  const { id } = useParams();
  const { user, loading } = useAuth();
  const storeWorkspace = useSellerStoreWorkspace(user?.role);

  if (loading || storeWorkspace === null) return <div className="flex min-h-[300px] items-center justify-center"><CircularProgress /></div>;
  if (user?.role === "seller" || (user?.role === "admin" && storeWorkspace)) {
    return <ProductForm productId={id as string} sellerReviewMode />;
  }
  return <ProductForm productId={id as string} />;
}
