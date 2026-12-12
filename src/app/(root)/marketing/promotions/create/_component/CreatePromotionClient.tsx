// app/marketing/promotions/create/_component/CreatePromotionClient.tsx
"use client";

import { useEffect, useState } from "react";
import { createPromotion } from "@/lib/api/promotion";
import { getPromotionOptions, type PromotionOptions } from "@/lib/api/promotion";
import { PromotionComposer } from "@/app/(root)/marketing/components/PromotionComposer";

export default function CreatePromotionClient({
  initialOptions,
  initialError = null,
}: {
  initialOptions: PromotionOptions | null;
  initialError?: string | null;
}) {
  const [options, setOptions] = useState<PromotionOptions | null>(initialOptions);
  const [error, setError] = useState<string | null>(initialError);
  useEffect(() => {
    if (options || error) return;
    getPromotionOptions().then(setOptions).catch((err: any) => {
      setError(err?.response?.data?.error || err?.message || "Failed to load promotion options.");
    });
  }, [options, error]);

  if (error) {
    return (
      <div className="mx-auto w-full max-w-3xl px-3 py-6 sm:px-6">
          <p className="text-[13px] text-destructive">{error}</p>
      </div>
    );
  }

  if (!options) {
    return (
      <div className="mx-auto w-full max-w-3xl px-3 py-6 sm:px-6">
        <p className="text-[13px] text-muted-foreground">Loading…</p>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-3 py-6 sm:px-6">
      <PromotionComposer
        customerGroups={options.customerGroups}
        otherPromotions={options.promotions}
        products={options.products}
        categories={options.categories}
        brands={options.brands}
        collections={options.collections}
        sellerWorkspace={options.sellerWorkspace}
        onSubmit={createPromotion}
      />
    </div>
  );
}
