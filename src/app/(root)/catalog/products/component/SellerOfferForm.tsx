// components/SellerOfferForm.tsx
"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CircularProgress } from "@mui/material";
import { toast } from "react-hot-toast";
import api from "@/lib/api";
import { getUnits } from "@/lib/api/unit";
import {
  createSellerListing,
  getSellerCatalogProduct,
} from "@/lib/api/seller";
import { AttributeField } from "@/app/(root)/catalog/products/component/AttributeFields";
import { ArrowBack } from "@mui/icons-material";

type OfferAttribute = {
  id?: string;
  code: string;
  name: string;
  type: string;
  options?: any[];
  isRequired?: boolean;
  isOffer?: boolean;
  isVariantAttribute?: boolean;
  unitFamily?: any;
  sortOrder?: number;
};

type OfferGroup = {
  id: string;
  name: string;
  code?: string;
  attributes?: OfferAttribute[];
  children?: OfferGroup[];
};

type OfferSet = {
  id: string;
  title: string;
  code?: string;
  sortOrder?: number;
  groups?: OfferGroup[];
};

type OfferFieldGroup = {
  key: string;
  setTitle: string;
  name: string;
  fields: OfferAttribute[];
};

function normalizeCode(code?: string): string {
  if (!code) return "";
  return code.replace(/_([a-z])/g, (_, char: string) => char.toUpperCase());
}

function isEmptyValue(value: unknown): boolean {
  if (value === undefined || value === null) return true;
  if (typeof value === "string") return value.trim() === "";
  if (Array.isArray(value)) return value.length === 0;
  return false;
}

function variantKey(variant: Record<string, any>, index: number): string {
  return String(
    variant.variantId ?? variant._id ?? variant.sku ?? `variant-${index}`,
  );
}

function variantLabel(variant: Record<string, any>, index: number): string {
  const excluded = new Set([
    "_id", "variantId", "sku", "price", "listPrice", "quantity", "reserved",
    "images", "mainImage", "productCode", "normalizedBarcode", "lowStockThreshold",
  ]);
  const values = Object.entries(variant ?? {})
    .filter(([key, value]) => !excluded.has(normalizeCode(key)) && value != null && value !== "")
    .map(([, value]) => String(value));
  return values.join(" / ") || `Variant ${index + 1}`;
}

function sellerOfferCore(values: Record<string, any>) {
  return {
    price: Number(values?.price),
    quantity: Number(values?.quantity),
    sellerSku: String(values?.sellerSku ?? ""),
  };
}

function stripSellerOfferCoreAttributes(values: Record<string, any>) {
  const attributes = { ...(values ?? {}) };
  delete attributes.price;
  delete attributes.quantity;
  delete attributes.sellerSku;
  return attributes;
}

function normalizeRecord(values: Record<string, any> | undefined) {
  const out: Record<string, any> = {};
  for (const [key, value] of Object.entries(values ?? {})) {
    out[normalizeCode(key)] = value;
  }
  return out;
}

function collectOfferGroups(
  sets: OfferSet[],
  hasVariants: boolean,
  variantOffer: boolean,
): OfferFieldGroup[] {
  const out: OfferFieldGroup[] = [];
  const matches = (attribute: OfferAttribute) => {
    if (attribute.isOffer !== true) return false;
    if (!hasVariants) return !variantOffer;
    return variantOffer
      ? attribute.isVariantAttribute === true
      : attribute.isVariantAttribute !== true;
  };
  for (const set of sets ?? []) {
    const walk = (groups: OfferGroup[] | undefined, path: string[]) => {
      for (const group of groups ?? []) {
        const fields = (group.attributes ?? []).filter(matches);
        if (fields.length > 0) {
          out.push({
            key: `${set.id}:${[...path, group.id].join("/")}`,
            setTitle: set.title ?? "",
            name: group.name ?? "Offer",
            fields,
          });
        }
        walk(group.children, [...path, group.id]);
      }
    };
    walk(set.groups, []);
  }
  return out;
}

export default function SellerOfferForm({ productId }: { productId: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [formErrors, setFormErrors] = useState<string[]>([]);

  const [product, setProduct] = useState<Record<string, any> | null>(null);
  const [listing, setListing] = useState<Record<string, any> | null>(null);
  const [meta, setMeta] = useState<Record<string, any>>({});
  const [sets, setSets] = useState<OfferSet[]>([]);
  const [units, setUnits] = useState<any[]>([]);
  const [attributes, setAttributes] = useState<Record<string, any>>({});
  const [variantAttrs, setVariantAttrs] = useState<
    Record<string, Record<string, any>>
  >({});
  const [selectedVariantIds, setSelectedVariantIds] = useState<string[]>([]);
  const [protectedVariantIds, setProtectedVariantIds] = useState<string[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const detail = await getSellerCatalogProduct(productId);
      const foundProduct = detail?.product ?? detail;
      if (!foundProduct?._id) {
        throw new Error("This catalog product is not available to your store.");
      }
      const foundListing = detail?.listing ?? null;
      const categoryId =
        foundProduct.categoryId?._id ?? foundProduct.categoryId ?? "";
      const [setsResponse, unitRows] = await Promise.all([
        api.get(
          `/catalog/categories/${encodeURIComponent(String(categoryId))}/attribute-sets`,
        ),
        getUnits().catch(() => []),
      ]);
      const rawSets = setsResponse.data?.data;
      const setRows: OfferSet[] = Array.isArray(rawSets) ? rawSets : [];
      setProduct(foundProduct);
      setListing(foundListing);
      setMeta({
        canList: detail?.canList !== false,
        createdByCurrentStore: detail?.createdByCurrentStore === true,
        reviewStatus:
          foundProduct.reviewStatus ??
          detail?.reviewStatus ??
          "approved",
        reviewNote: foundProduct.reviewNote ?? detail?.reviewNote ?? null,
      });
      setSets(setRows);
      setUnits(Array.isArray(unitRows) ? unitRows : []);

      const variants = Array.isArray(foundProduct.variants)
        ? foundProduct.variants
        : [];
      const savedVariants = Array.isArray(foundListing?.variants)
        ? foundListing.variants
        : [];
      const seededVariants: Record<string, Record<string, any>> = {};
      const selected: string[] = [];
      const locked: string[] = [];
      variants.forEach((variant: any, index: number) => {
        const id = variantKey(variant, index);
        const saved = savedVariants.find(
          (entry: any) => String(entry.variantId) === id,
        );
        seededVariants[id] = {
          ...normalizeRecord(saved?.attributes),
          price: saved?.price == null ? "" : String(saved.price),
          quantity: saved?.quantity == null ? "" : String(saved.quantity),
          sellerSku: saved?.sku ?? "",
        };
        if (saved && saved.isActive !== false) selected.push(id);
        if (saved && Number(saved.reserved ?? 0) > 0) locked.push(id);
      });
      setVariantAttrs(seededVariants);
      setSelectedVariantIds(selected);
      setProtectedVariantIds(locked);
      setAttributes({
        ...normalizeRecord(foundListing?.attributes),
        price: foundListing?.price == null ? "" : String(foundListing.price),
        quantity:
          foundListing?.quantity == null ? "" : String(foundListing.quantity),
        sellerSku: foundListing?.sellerSku ?? "",
      });
    } catch (caught: any) {
      setError(
        caught?.response?.data?.error ??
          caught?.message ??
          "Could not load this offer.",
      );
    } finally {
      setLoading(false);
    }
  }, [productId]);

  useEffect(() => {
    void load();
  }, [load]);

  const hasVariants =
    product?.hasVariants === true &&
    Array.isArray(product?.variants) &&
    product.variants.length > 0;
  const variants: Record<string, any>[] = Array.isArray(product?.variants)
    ? product.variants
    : [];

  const rootGroups = useMemo(
    () => collectOfferGroups(sets, hasVariants, false),
    [sets, hasVariants],
  );
  const variantGroups = useMemo(
    () => collectOfferGroups(sets, hasVariants, true),
    [sets, hasVariants],
  );
  const rootFields = useMemo(
    () => rootGroups.flatMap((group) => group.fields),
    [rootGroups],
  );
  const variantFields = useMemo(
    () => variantGroups.flatMap((group) => group.fields),
    [variantGroups],
  );
  const noOfferFields = rootFields.length === 0 && variantFields.length === 0;

  const updateRoot = (code: string, value: any) => {
    setAttributes((current) => ({ ...current, [code]: value }));
  };
  const updateVariant = (variantId: string, code: string, value: any) => {
    setVariantAttrs((current) => ({
      ...current,
      [variantId]: { ...(current[variantId] ?? {}), [code]: value },
    }));
  };
  const toggleVariant = (variantId: string, selected: boolean) => {
    if (!selected && protectedVariantIds.includes(variantId)) return;
    setSelectedVariantIds((current) =>
      selected
        ? current.includes(variantId)
          ? current
          : [...current, variantId]
        : current.filter((entry) => entry !== variantId),
    );
  };

  const validate = (): string[] => {
    const errors: string[] = [];
    for (const field of rootFields) {
      if (
        field.isRequired &&
        isEmptyValue(attributes[normalizeCode(field.code)])
      ) {
        errors.push(`${field.name} is required.`);
      }
    }
    if (hasVariants) {
      if (selectedVariantIds.length === 0) {
        errors.push("Select at least one variant for your store offer.");
      }
      variants.forEach((variant, index) => {
        const id = variantKey(variant, index);
        if (!selectedVariantIds.includes(id)) return;
        const values = variantAttrs[id] ?? {};
        for (const field of variantFields) {
          if (field.isRequired && isEmptyValue(values[normalizeCode(field.code)])) {
            errors.push(`${variantLabel(variant, index)}: ${field.name} is required.`);
          }
        }
        const merged = {
          ...attributes,
          ...Object.fromEntries(
            Object.entries(values).filter(([, value]) => !isEmptyValue(value)),
          ),
        };
        const core = sellerOfferCore(merged);
        if (!Number.isFinite(core.price) || core.price <= 0) {
          errors.push(
            `${variantLabel(variant, index)}: a positive offer price is required.`,
          );
        }
        if (
          !Number.isInteger(core.quantity) ||
          core.quantity < 0 ||
          !String(merged.quantity ?? "").trim()
        ) {
          errors.push(
            `${variantLabel(variant, index)}: a valid stock quantity is required.`,
          );
        }
      });
    } else {
      const core = sellerOfferCore(attributes);
      if (!Number.isFinite(core.price) || core.price <= 0) {
        errors.push("Complete the category-configured offer price.");
      }
      if (
        !Number.isInteger(core.quantity) ||
        core.quantity < 0 ||
        !String(attributes.quantity ?? "").trim()
      ) {
        errors.push("Complete the category-configured stock field.");
      }
    }
    return Array.from(new Set(errors));
  };

  const save = async () => {
    if (!product?._id || saving) return;
    const errors = validate();
    setFormErrors(errors);
    if (errors.length > 0) return;
    setSaving(true);
    try {
      const rootCore = sellerOfferCore(attributes);
      const variantPayload = hasVariants
        ? variants
            .map((variant: any, index: number) => {
              const id = variantKey(variant, index);
              if (!selectedVariantIds.includes(id)) return null;
              const values = variantAttrs[id] ?? {};
              const merged = {
                ...attributes,
                ...Object.fromEntries(
                  Object.entries(values).filter(([, value]) => !isEmptyValue(value)),
                ),
              };
              const core = sellerOfferCore(merged);
              return {
                variantId: id,
                price: core.price,
                quantity: core.quantity,
                sku: core.sellerSku,
                attributes: stripSellerOfferCoreAttributes(values),
              };
            })
            .filter(Boolean)
        : undefined;
      await createSellerListing({
        productId: String(product._id),
        price:
          !hasVariants && Number.isFinite(rootCore.price) ? rootCore.price : 0,
        quantity:
          !hasVariants &&
          Number.isInteger(rootCore.quantity) &&
          rootCore.quantity >= 0
            ? rootCore.quantity
            : 0,
        sellerSku: hasVariants ? "" : rootCore.sellerSku,
        attributes: stripSellerOfferCoreAttributes(attributes),
        variants: variantPayload,
      });
      toast.success(
        listing ? "Your store offer was updated." : "Your store offer is live.",
      );
      router.push("/catalog/products");
    } catch (caught: any) {
      const fieldErrors =
        caught?.response?.data?.errors ?? caught?.response?.data?.data ?? null;
      const messages: string[] = [];
      if (fieldErrors && typeof fieldErrors === "object") {
        for (const value of Object.values(fieldErrors)) {
          if (Array.isArray(value)) {
            for (const entry of value) messages.push(String(entry));
          } else if (value) {
            messages.push(String(value));
          }
        }
      }
      const message =
        messages[0] ??
        caught?.response?.data?.error ??
        caught?.message ??
        "Could not save your offer.";
      setFormErrors(messages.length > 0 ? messages : [message]);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const renderFieldGroups = (
    groups: OfferFieldGroup[],
    values: Record<string, any>,
    onChange: (code: string, value: any) => void,
  ) => {
    let lastSet = "";
    return groups.map((group) => {
      const showSetTitle = group.setTitle && group.setTitle !== lastSet;
      lastSet = group.setTitle;
      return (
        <div key={group.key} className="mb-4 last:mb-0">
          {showSetTitle && (
            <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              {group.setTitle}
            </h3>
          )}
          <h4 className="mb-2 text-sm font-semibold text-foreground">
            {group.name}
          </h4>
          <div className="flex flex-col gap-2.5">
            {group.fields.map((attribute) => {
              const code = normalizeCode(attribute.code);
              return (
                <AttributeField
                  key={attribute.id ?? code}
                  productId={String(product?._id ?? productId)}
                  attribute={attribute as any}
                  field={values[code]}
                  handleAttributeChange={(_field: string, value: any) =>
                    onChange(code, value)
                  }
                  units={units}
                  sellerMode
                />
              );
            })}
          </div>
        </div>
      );
    });
  };

  if (loading) {
    return (
      <div className="flex min-h-[300px] items-center justify-center">
        <CircularProgress />
      </div>
    );
  }

  if (error || !product) {
    return (
      <div className="mx-auto max-w-2xl rounded-xl border border-border bg-card p-5">
        <p className="text-sm text-destructive">{error ?? "Product not found."}</p>
        <Link
          href="/catalog/products"
          className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
        >
          <ArrowBack fontSize="small" /> Back to products
        </Link>
      </div>
    );
  }

  const reviewStatus = String(
    product.reviewStatus ?? meta.reviewStatus ?? "approved",
  );
  const ownProduct = meta.createdByCurrentStore === true;
  const canList = meta.canList !== false || Boolean(listing);
  const canEditProduct =
    ownProduct && String(product.reviewStatus ?? "") === "changes_requested";

  return (
    <div className="mx-auto max-w-3xl space-y-4 pb-10">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link
            href="/catalog/products"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowBack fontSize="small" /> Products &amp; your offers
          </Link>
          <h1 className="mt-1 text-2xl font-semibold">Your offer</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Set the store-specific offer for{" "}
            <span className="font-medium text-foreground">
              {product.name}
            </span>
            {product.brand?.name || product.brandName
              ? ` · ${product.brand?.name ?? product.brandName}`
              : ""}
            {product.categoryId?.name || product.categoryName
              ? ` · ${product.categoryId?.name ?? product.categoryName}`
              : ""}
            .
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Product information is managed in the shared catalog product form.
            This form only uses the category properties marked as{" "}
            <span className="font-medium">offer fields</span>.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {ownProduct && (
            <span className="rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-medium text-primary">
              Created by your store
            </span>
          )}
          {listing && (
            <span className="rounded-full bg-muted px-2.5 py-1 text-[11px] font-medium">
              Your listing
            </span>
          )}
          {reviewStatus === "pending_review" && (
            <span className="rounded-full bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-700">
              Awaiting approval
            </span>
          )}
          {reviewStatus === "changes_requested" && (
            <span className="rounded-full bg-orange-500/10 px-2.5 py-1 text-[11px] font-medium text-orange-700">
              Changes requested
            </span>
          )}
        </div>
      </div>

      {meta.reviewNote && reviewStatus === "changes_requested" && (
        <div className="rounded-xl border border-orange-200 bg-orange-50 px-4 py-3 text-sm text-orange-900">
          Admin note: {meta.reviewNote}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {canEditProduct ? (
          <Link
            href={`/catalog/products/edit/${encodeURIComponent(String(product._id))}`}
            className="rounded-lg border border-border px-3 py-2 text-xs font-medium hover:bg-muted"
          >
            Update product details
          </Link>
        ) : !ownProduct ? (
          <Link
            href={`/catalog/products/request-edit/${encodeURIComponent(String(product._id))}`}
            className="rounded-lg border border-border px-3 py-2 text-xs font-medium hover:bg-muted"
          >
            Suggest a product edit
          </Link>
        ) : null}
        {reviewStatus === "pending_review" && ownProduct && (
          <span className="text-xs text-muted-foreground">
            You can prepare your offer while the product is being reviewed; it
            goes live once the product is approved.
          </span>
        )}
      </div>

      {!canList && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          This product is not available for a store offer yet. Choose an active
          catalog product or one created by your store.
        </div>
      )}

      <div className="rounded-2xl border border-border bg-card p-5">
        {noOfferFields ? (
          <div className="rounded-xl bg-muted/40 px-4 py-4 text-sm text-muted-foreground">
            This category has no properties marked as offer fields yet. Ask an
            administrator to flag the offer properties on the category (price,
            stock, seller SKU, condition, carrier, ...).
          </div>
        ) : (
          <div className="space-y-1">
            {rootGroups.length > 0 && (
              <div className="mb-4">
                <h2 className="mb-3 text-base font-semibold">Offer details</h2>
                {renderFieldGroups(rootGroups, attributes, updateRoot)}
              </div>
            )}
            {hasVariants && (
              <div>
                <h2 className="text-base font-semibold">
                  Your offer for each variant
                </h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  Select the variants you offer. Variant-specific offer fields
                  can be set per variant; shared offer fields above are used as
                  defaults.
                </p>
                <div className="mt-3 space-y-3">
                  {variants.map((variant, index) => {
                    const id = variantKey(variant, index);
                    const selected = selectedVariantIds.includes(id);
                    const locked = protectedVariantIds.includes(id);
                    return (
                      <div
                        key={id}
                        className="rounded-xl border border-border/70 p-3"
                      >
                        <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium">
                          <input
                            type="checkbox"
                            checked={selected}
                            disabled={saving || locked}
                            onChange={(event) =>
                              toggleVariant(id, event.target.checked)
                            }
                          />
                          <span>{variantLabel(variant, index)}</span>
                          {locked && (
                            <span className="text-[11px] font-normal text-muted-foreground">
                              reserved stock — stays offered
                            </span>
                          )}
                        </label>
                        {selected && (
                          <div className="mt-3 border-t border-border/60 pt-3">
                            {variantGroups.length > 0 ? (
                              renderFieldGroups(
                                variantGroups,
                                variantAttrs[id] ?? {},
                                (code, value) => updateVariant(id, code, value),
                              )
                            ) : (
                              <p className="text-xs text-muted-foreground">
                                No variant-specific offer fields are configured
                                for this category; the shared offer fields above
                                apply to this variant.
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {formErrors.length > 0 && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            <ul className="list-disc space-y-1 pl-4">
              {formErrors.map((message) => (
                <li key={message}>{message}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="mt-5 flex items-center justify-between gap-3">
          <Link
            href="/catalog/products"
            className="rounded-xl px-4 py-2.5 text-sm font-semibold text-muted-foreground transition hover:bg-muted"
          >
            Cancel
          </Link>
          <button
            type="button"
            disabled={saving || noOfferFields || !canList}
            onClick={() => void save()}
            className="rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-55"
          >
            {saving
              ? "Saving…"
              : listing
                ? "Save your offer"
                : "Publish your offer"}
          </button>
        </div>
      </div>
    </div>
  );
}
