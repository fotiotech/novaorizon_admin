// app/marketing/promotions/edit/[id]/_component/EditPromotionClient.tsx
"use client";

import { useEffect, useState } from "react";
import { PromotionComposer } from "@/app/(root)/marketing/components/PromotionComposer";
import { getPromotion, getPromotionOptions, updatePromotion, type PromotionOptions } from "@/lib/api/promotion";

/** Coerce an array of ObjectIds OR populated docs → string IDs. */
function toIdList(arr: any[] | undefined | null): string[] {
  if (!Array.isArray(arr)) return [];
  return arr.map((x) =>
    x && typeof x === "object" && "_id" in x ? String(x._id) : String(x),
  );
}

export default function EditPromotionClient({
  promotionId,
}: {
  promotionId: string;
}) {
  const [promotion, setPromotion] = useState<any | null>(null);
  const [options, setOptions] = useState<PromotionOptions | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    Promise.all([getPromotion(promotionId), getPromotionOptions()])
      .then(([promotionData, optionsData]) => {
        if (!active) return;
        setPromotion(promotionData);
        setOptions(optionsData);
      })
      .catch((err: any) => {
        if (active) setError(err?.response?.data?.error || err?.message || "Failed to load promotion.");
      });
    return () => { active = false; };
  }, [promotionId]);

  if (error) {
    return (
      <div className="mx-auto w-full max-w-3xl sm:px-6">
        <p className="text-[13px] text-destructive">{error}</p>
      </div>
    );
  }

  if (!promotion || !options) {
    return (
      <div className="mx-auto w-full max-w-3xl sm:px-6">
        <p className="text-[13px] text-muted-foreground">Loading…</p>
      </div>
    );
  }

  const p: any = promotion;

  // Normalise Map → plain object; drop empty entries so the form
  // doesn't render stray blank inputs.
  const propertyValues: Record<string, any> = {};
  if (p.propertyValues) {
    const entries: Array<[string, any]> =
      p.propertyValues instanceof Map
        ? Array.from(p.propertyValues.entries() as Iterable<[string, any]>)
        : Object.entries(p.propertyValues as Record<string, any>);

    for (const [k, v] of entries) {
      if (v !== undefined && v !== null && v !== "") {
        propertyValues[k] = v;
      }
    }
  }

  const initialValues = {
    name: p.name ?? "",
    code: p.code ?? "",
    description: p.description ?? "",
    startDate: p.startDate
      ? new Date(p.startDate).toISOString().slice(0, 16)
      : "",
    endDate: p.endDate ? new Date(p.endDate).toISOString().slice(0, 16) : "",
    isActive: p.isActive ?? true,
    priority: p.priority ?? 0,
    calculationType:
      p.promotionType?.calculationType ?? ("percentage" as const),
    propertyValues,
    scope: {
      appliesTo: (p.scope?.appliesTo === "all" ? "all" : "selected") as
        | "all"
        | "selected",
      match: (p.scope?.match === "any" ? "any" : "all") as
        | "all"
        | "any",
      rules: Array.isArray(p.scope?.rules) ? p.scope.rules : [],
      productIds: toIdList(p.scope?.productIds),
      categoryIds: toIdList(p.scope?.categoryIds),
      brandIds: toIdList(p.scope?.brandIds),
      collectionIds: toIdList(p.scope?.collectionIds),
      excludeProductIds: toIdList(p.scope?.excludeProductIds),
    },
    customerEligibility: {
      allCustomers: p.customerEligibility?.allCustomers ?? true,
      customerGroupIds: toIdList(p.customerEligibility?.customerGroupIds),
      minOrderAmount: p.customerEligibility?.minOrderAmount ?? 0,
    },
    usageLimits: {
      totalUses: p.usageLimits?.totalUses ?? null,
      perCustomer: p.usageLimits?.perCustomer ?? null,
      perOrder: p.usageLimits?.perOrder ?? 1,
    },
    stackable: p.stackable ?? false,
    exclusiveWith: toIdList(p.exclusiveWith),
  };

  const otherPromotions = options.promotions.filter(
    (x) => x.value !== promotionId,
  );

  return (
    <div className="mx-auto w-full max-w-3xl sm:px-6">
      <PromotionComposer
        initialValues={initialValues}
        customerGroups={options.customerGroups}
        otherPromotions={otherPromotions}
        products={options.products}
        categories={options.categories}
        brands={options.brands}
        collections={options.collections}
        sellerWorkspace={options.sellerWorkspace}
        onSubmit={(data: any) => updatePromotion(promotionId, data)}
      />
    </div>
  );
}
