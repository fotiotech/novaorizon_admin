// components/ProductForm.tsx
"use client";

import React, {
  useState,
  useEffect,
  useMemo,
  useCallback,
  useRef,
  memo,
} from "react";
import { useRouter } from "next/navigation";
import {
  CircularProgress,
  Alert,
  Stepper,
  Step,
  StepLabel,
  Switch,
} from "@mui/material";
import { toast } from "react-hot-toast";
import api from "@/lib/api";

import { fetchCategoryAttributeSets } from "@/lib/api/category";
import { getUnits } from "@/lib/api/unit";
import {
  createProduct,
  updateProduct,
  findProductById,
  type CreateOrUpdateResult,
} from "@/lib/api/product";
import {
  saveProductDraft,
  getProductDraft,
  deleteProductDraft,
} from "@/lib/api/product-draft";

import { AttributeField } from "@/app/(root)/catalog/products/component/AttributeFields";
import ManageRelatedProduct from "./ManageRelatedProduct";
import VariantsManager from "@/app/(root)/catalog/products/component/variants/VariantOption";
import { isValidBarcode } from "@/app/lib/products/barcode";
import { ConfirmDialog } from "@/components/ux/ConfirmDialog";
import {
  getOrCreateNewProductDraftKey,
  clearNewProductDraftKey,
} from "@/app/lib/products/draftKeys";
import {
  createSellerCatalogProduct,
  createSellerListing,
  getSellerCatalogProduct,
  getSellerProductEditRequest,
  submitSellerProductEditRequest,
  updateSellerCreatedProduct,
} from "@/lib/api/seller";

// ------------------------------------------------------------------
// Types
// ------------------------------------------------------------------
export type AttributeDetail = {
  id: string;
  code: string;
  name: string;
  options?: string[];
  type: string;
  isRequired?: boolean;
  isHighlight?: boolean;
  isVariant?: boolean;
  isVariantAttribute?: boolean;
  isOffer?: boolean;
  unitFamily?: { id: string; name: string; baseUnit: string } | null;
  sortOrder: number;
};

export type GroupNode = {
  id: string;
  code: string;
  name: string;
  parentId: string | null;
  sortOrder: number;
  attributes: AttributeDetail[];
  children: GroupNode[];
};

type AttributeSetStep = {
  id: string;
  title: string;
  code: string;
  sortOrder: number;
  groups: GroupNode[];
};

type AttributeStep = {
  kind: "attributes";
  id: string;
  title: string;
  sortOrder: number;
  groups: GroupNode[];
};

type VariantsStep = {
  kind: "variants";
  id: "__variants__";
  title: string;
  sortOrder: number;
};

type SellerOfferStep = {
  kind: "seller-offer";
  id: "__seller_offer__";
  title: string;
  sortOrder: number;
};

type RenderStep = AttributeStep | VariantsStep | SellerOfferStep;

function removeSellerOfferFields(groups: GroupNode[]): GroupNode[] {
  return (groups ?? []).flatMap((group) => {
    const code = normalizeCode(group.code).toLowerCase();
    if (["offers", "offerids", "promotions", "promotionids"].includes(code)) return [];
    const attributes = (group.attributes ?? []).filter((attribute) =>
      attribute.isOffer !== true && !["promotions", "offerids", "promotionids"].includes(normalizeCode(attribute.code).toLowerCase()),
    );
    const children = removeSellerOfferFields(group.children ?? []);
    return attributes.length || children.length
      ? [{ ...group, attributes, children }]
      : [];
  });
}

const VARIANTS_STEP_ID = "__variants__";
const SELLER_OFFER_STEP_ID = "__seller_offer__";
/** Groups rendered by the Variants step instead of the attribute steps. */
const VARIANT_GROUP_CODES = new Set([
  "variantThemes",
  "variantFields",
  "variants",
]);

/** Sets that configure the store, not an individual product. */
const STORE_LEVEL_SET_CODES = new Set([
  "logisticsandshipping",
  "logistics",
  "shipping",
]);

// ------------------------------------------------------------------
// Helpers
// ------------------------------------------------------------------
const isEmptyValue = (value: any): boolean => {
  if (value === undefined || value === null) return true;
  if (typeof value === "string") return value.trim() === "";
  if (Array.isArray(value)) return value.length === 0;
  if (typeof value === "object") {
    if ("value" in value) return isEmptyValue(value.value);
    return Object.keys(value).length === 0;
  }
  return false;
};

const normalizeCode = (code?: string): string => {
  if (!code) return "";
  return code.replace(/_([a-z])/g, (_, char: string) => char.toUpperCase());
};

const isEnabledFlag = (value: unknown): boolean => {
  if (value === true || value === 1) return true;
  if (typeof value !== "string") return false;
  return ["true", "1", "yes", "on"].includes(value.trim().toLowerCase());
};

const RELATIONSHIP_ATTR_CODES = new Set(["relatedProducts", "relationshipType"]);

const isRelationshipAttribute = (attr: { code?: string }) =>
  RELATIONSHIP_ATTR_CODES.has(normalizeCode(attr.code));

const groupHasRelationshipAttributes = (group: GroupNode): boolean =>
  normalizeCode(group.code) === "productRelationships" ||
  group.attributes.some(isRelationshipAttribute) ||
  (group.children || []).some(groupHasRelationshipAttributes);

const toScalarId = (value: any): string | null => {
  if (!value) return null;
  if (typeof value === "string") return value;
  if (typeof value === "number") return String(value);
  if (Array.isArray(value)) return toScalarId(value[0]) || null;
  if (typeof value === "object") {
    if (
      value instanceof Date === false &&
      (typeof value.toHexString === "function" ||
        value._bsontype === "ObjectId" ||
        value.constructor?.name === "ObjectId")
    ) {
      return value.toString();
    }
    const nested =
      value._id ?? value.id ?? value.value ?? value.categoryId ?? value.brand;
    if (nested !== undefined && nested !== null && nested !== value) {
      const scalar = toScalarId(nested);
      if (scalar) return scalar;
    }
    const candidate =
      Object.prototype.toString.call(value) === "[object Object]"
        ? ""
        : String(value);
    return candidate && candidate !== "[object Object]" ? candidate : null;
  }
  return null;
};

function normalizeVariantValues(data: any): Record<string, string[]> {
  if (!data) return {};
  if (Array.isArray(data)) {
    const obj: Record<string, string[]> = {};
    data.forEach((item) => {
      if (item && typeof item === "object" && "k" in item && "v" in item) {
        const key = normalizeCode(item.k);
        const values = Array.isArray(item.v) ? item.v : [item.v];
        obj[key] = values;
      }
    });
    return obj;
  }
  if (typeof data === "object") {
    const obj: Record<string, string[]> = {};
    Object.entries(data).forEach(([k, v]) => {
      const key = normalizeCode(k);
      const values = Array.isArray(v)
        ? v
        : v !== undefined && v !== null
          ? [v]
          : [];
      obj[key] = values;
    });
    return obj;
  }
  return {};
}

function getGroupRelevantKeys(group: GroupNode): string[] {
  const keys: string[] = [];
  group.attributes.forEach((attr) => keys.push(normalizeCode(attr.code)));
  group.children.forEach((child) => keys.push(...getGroupRelevantKeys(child)));
  if (groupHasRelationshipAttributes(group)) {
    keys.push("relatedProducts", "relationshipType");
  }
  return keys;
}

function stripVariantGroups(
  groups: GroupNode[],
  hasVariants = false,
  variantThemeCodes: Set<string> = new Set(),
  perVariantCodes: Set<string> = new Set(),
): GroupNode[] {
  return groups
    .filter((g) => {
      const code = normalizeCode(g.code);
      if (VARIANT_GROUP_CODES.has(code)) return false;
      if (["offers", "offerids", "promotions", "promotionids"].includes(code.toLowerCase())) return false;
      // Inventory and product code are per-variant when variants exist.
      if (hasVariants && (code === "inventory" || code === "productCode")) return false;
      return true;
    })
    .map((g) => ({
      ...g,
      // When variants exist, only attributes explicitly selected as
      // per-variant belong in the Variants step. Unselected flagged
      // attributes stay editable as shared product-level fields.
      attributes: g.attributes.filter((a) => {
        if (a.isOffer === true) return false;
        if (["offers", "offerids", "promotions", "promotionids"].includes(normalizeCode(a.code).toLowerCase())) return false;
        if (!hasVariants) return true;
        const attrCode = normalizeCode(a.code);
        if (a.isVariant === true || variantThemeCodes.has(attrCode)) {
          return false;
        }
        if (a.isVariantAttribute === true) {
          return !perVariantCodes.has(attrCode);
        }
        return true;
      }),
      children: stripVariantGroups(
        g.children || [],
        hasVariants,
        variantThemeCodes,
        perVariantCodes,
      ),
    }))
    .filter((g) => g.attributes.length > 0 || g.children.length > 0);
}

const findGroupByCode = (
  groups: GroupNode[],
  code: string,
): GroupNode | null => {
  for (const g of groups) {
    if (normalizeCode(g.code) === code) return g;
    const found = findGroupByCode(g.children || [], code);
    if (found) return found;
  }
  return null;
};

const findGroupInSteps = (
  steps: AttributeSetStep[],
  code: string,
): GroupNode | null => {
  for (const step of steps) {
    const found = findGroupByCode(step.groups, code);
    if (found) return found;
  }
  return null;
};

/** Case-insensitive walk for an attribute by code. */
function findAttributeByCode(
  groups: GroupNode[],
  code: string,
): AttributeDetail | null {
  const target = code.toLowerCase();
  for (const g of groups) {
    for (const a of g.attributes) {
      if (a.code && a.code.toLowerCase() === target) return a;
    }
    const found = findAttributeByCode(g.children || [], code);
    if (found) return found;
  }
  return null;
}

function formatReadOnlyAttributeValue(value: any): string {
  if (value === undefined || value === null || value === "") return "Not specified";
  if (Array.isArray(value)) {
    const formatted = value.map(formatReadOnlyAttributeValue).filter((item) => item !== "Not specified");
    return formatted.length ? formatted.join(", ") : "Not specified";
  }
  if (typeof value === "object") {
    if (typeof value.toHexString === "function" || value._bsontype === "ObjectId") {
      return "Linked item";
    }
    const label = value.name ?? value.label ?? value.title ?? value.displayName ?? value.url ?? value.src;
    if (label) return String(label);
    if ("value" in value) {
      const content = formatReadOnlyAttributeValue(value.value);
      return value.unit && content !== "Not specified" ? `${content} ${value.unit}` : content;
    }
    const nestedValues = Object.entries(value)
      .filter(([key, nested]) => !["_id", "id", "__v", "_bsontype", "buffer"].includes(key) && nested !== undefined && nested !== null)
      .map(([, nested]) => formatReadOnlyAttributeValue(nested))
      .filter((nested) => nested !== "Not specified" && nested !== "Linked item");
    return [...new Set(nestedValues)].join(" · ") || "Linked item";
  }
  if (typeof value === "string") return value.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim() || "Not specified";
  return String(value);
}

let cachedCategoryNames: Map<string, string> | null = null;
let categoryNamesRequest: Promise<Map<string, string>> | null = null;

function fetchReadOnlyCategoryNames(): Promise<Map<string, string>> {
  if (cachedCategoryNames) return Promise.resolve(cachedCategoryNames);
  if (!categoryNamesRequest) {
    categoryNamesRequest = api.get("/catalog/categories/tree").then((response) => {
      const names = new Map<string, string>();
      const visit = (rows: any[]) => {
        for (const row of rows ?? []) {
          if (row?._id && row?.name) names.set(String(row._id), String(row.name));
          if (Array.isArray(row?.children)) visit(row.children);
        }
      };
      visit(response.data?.data ?? []);
      cachedCategoryNames = names;
      return names;
    }).catch((error) => {
      categoryNamesRequest = null;
      throw error;
    });
  }
  return categoryNamesRequest;
}

function ReadOnlyAttributeField({
  attribute,
  value,
}: {
  attribute: AttributeDetail;
  value: any;
}) {
  const [categoryLabel, setCategoryLabel] = useState<string | null>(null);
  useEffect(() => {
    const directLabel = typeof value === "object" && value !== null
      ? value.name ?? value.label ?? value.title ?? value.displayName
      : null;
    const categoryId = toScalarId(value);
    if (attribute.type !== "category" || directLabel || !categoryId) {
      setCategoryLabel(null);
      return;
    }
    let active = true;
    void fetchReadOnlyCategoryNames()
      .then((names) => {
        if (active) setCategoryLabel(names.get(categoryId) ?? "Category");
      })
      .catch(() => {
        if (active) setCategoryLabel("Category");
      });
    return () => {
      active = false;
    };
  }, [attribute.type, value]);

  const selectedId = toScalarId(value) ?? (typeof value === "string" ? value : "");
  const configuredOptions = (attribute.options ?? []) as any[];
  const selectedOption = configuredOptions.find((option) => {
    if (typeof option === "string") return option === selectedId;
    const optionId = option?.value ?? option?._id ?? option?.id;
    return optionId != null && String(optionId) === selectedId;
  });
  const optionLabel = typeof selectedOption === "string"
    ? selectedOption
    : selectedOption?.label ?? selectedOption?.name ?? selectedOption?.title;
  const looksLikeReference = typeof value === "string" && /^[a-f\d]{24}$/i.test(value);
  const referenceType = ["select", "radio", "multi-select", "checkbox", "category"].includes(attribute.type);
  const displayValue = categoryLabel ?? optionLabel ?? (
    looksLikeReference && referenceType
      ? attribute.type === "category" ? "Category" : "Selected option"
      : value
  );
  const media = attribute.type === "file"
    ? (Array.isArray(value) ? value : [value])
        .map((entry) => typeof entry === "string" ? entry : entry?.url ?? entry?.src)
        .filter((entry): entry is string => typeof entry === "string" && /^https?:\/\//i.test(entry))
    : [];

  return (
    <div className="group relative min-w-0 overflow-hidden rounded-xl border border-border/70 bg-gradient-to-br from-card via-card to-muted/35 px-3.5 py-3 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-primary/35 hover:shadow-md">
      <span className="absolute inset-y-3 left-0 w-0.5 rounded-full bg-primary/20 transition-colors group-hover:bg-primary/60" />
      <p className="pl-2 text-[10px] font-semibold uppercase tracking-[0.09em] text-muted-foreground">{attribute.name}</p>
      {media.length > 0 ? (
        <div className="mt-2 flex flex-wrap gap-2 pl-2">
          {media.map((url, index) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={`${url}-${index}`} src={url} alt={attribute.name} className="h-16 w-16 rounded-lg border border-border/60 object-cover shadow-sm" />
          ))}
        </div>
      ) : (
        <p className="mt-1.5 break-words pl-2 text-sm font-medium leading-5 text-foreground">
          {formatReadOnlyAttributeValue(displayValue)}
        </p>
      )}
    </div>
  );
}

function SellerVariantReview({
  variants,
  attributes,
  variantFields,
  selectedVariantIds,
  protectedVariantIds,
  onToggleVariant,
}: {
  variants: Record<string, any>[];
  attributes: AttributeDetail[];
  variantFields: AttributeDetail[];
  selectedVariantIds: string[];
  protectedVariantIds: string[];
  onToggleVariant: (variantId: string, selected: boolean) => void;
}) {
  const fields = [...attributes, ...variantFields].filter((field, index, all) =>
    field.isOffer !== true && all.findIndex((candidate) => candidate.code === field.code) === index,
  );

  return (
    <section className="space-y-3 rounded-xl border border-border bg-card p-4">
      <div>
        <h2 className="text-sm font-semibold">Shared product variants</h2>
        <p className="mt-1 text-xs text-muted-foreground">Review the category-defined variant details and select the rows your store will offer.</p>
      </div>
      {variants.map((variant, index) => {
        const variantId = String(variant.variantId ?? variant._id ?? variant.sku ?? `variant-${index}`);
        const selected = selectedVariantIds.includes(variantId);
        const protectedByOrders = selected && protectedVariantIds.includes(variantId);
        return (
          <article key={variantId} className="space-y-3 rounded-lg border border-border p-3">
            <label className={`flex items-center gap-3 ${protectedByOrders ? "cursor-not-allowed" : "cursor-pointer"}`}>
              <input
                type="checkbox"
                checked={selected}
                onChange={(event) => onToggleVariant(variantId, event.target.checked)}
                disabled={protectedByOrders}
                className="h-4 w-4 accent-primary"
              />
              <span className="min-w-0 flex-1 text-sm font-medium">{offerRowLabel(variant, index)}</span>
              <span className="text-xs text-muted-foreground">{protectedByOrders ? "Open orders" : selected ? "Your store offer" : "Not selected"}</span>
            </label>
            {fields.length > 0 && (
              <div className="grid gap-2 sm:grid-cols-2">
                {fields.map((field) => (
                  <ReadOnlyAttributeField
                    key={field.id}
                    attribute={field}
                    value={variant[normalizeCode(field.code)] ?? variant[field.code] ?? variant.attributes?.[normalizeCode(field.code)] ?? variant.attributes?.[field.code]}
                  />
                ))}
              </div>
            )}
          </article>
        );
      })}
      {variants.length === 0 && <p className="text-sm text-muted-foreground">This product has no configured variants.</p>}
    </section>
  );
}

// ------------------------------------------------------------------
// GroupRenderer
// ------------------------------------------------------------------
interface GroupRendererProps {
  group: GroupNode;
  productId: string;
  productData: Record<string, any>;
  validationErrors: { [key: string]: string[] };
  handleChange: (field: string, value: any) => void;
  units: any[];
  sellerMode?: boolean;
  readOnly?: boolean;
  sellerOfferMode?: boolean;
  offerValues?: Record<string, any>;
  onOfferChange?: (field: string, value: any) => void;
}

const GroupRenderer = memo(
  ({
    group,
    productId,
    productData,
    validationErrors,
    handleChange,
    units,
    sellerMode = false,
    readOnly = false,
    sellerOfferMode = false,
    offerValues = {},
    onOfferChange,
  }: GroupRendererProps) => {
    const { id, code, name, attributes, children } = group;
    const groupErrors = validationErrors[id] || [];
    const normalizedCode = normalizeCode(code);
    const relationshipAttributes = attributes.filter(isRelationshipAttribute);

    if (normalizedCode === "productRelationships" && !readOnly && !sellerOfferMode) {
      return (
        <section key={id} className="mb-4">
          <h2 className="mb-2 text-sm font-semibold text-foreground">{name}</h2>
          <ManageRelatedProduct
            id={productId}
            product={productData}
            attribute={attributes}
            onUpdate={handleChange}
          />
          {children?.length > 0 &&
            children.map((child) => (
              <GroupRenderer
                key={child.id}
                group={child}
                productId={productId}
                productData={productData}
                validationErrors={validationErrors}
                handleChange={handleChange}
                units={units}
                sellerMode={sellerMode}
                readOnly={readOnly}
                sellerOfferMode={sellerOfferMode}
                offerValues={offerValues}
                onOfferChange={onOfferChange}
              />
            ))}
        </section>
      );
    }

    return (
      <section key={id} className="mb-4">
        <h2 className="mb-2 text-sm font-semibold text-foreground">{name}</h2>
        <div className="flex flex-col gap-2.5">
          {!readOnly && !sellerOfferMode && relationshipAttributes.length > 0 && (
            <ManageRelatedProduct
              id={productId}
              product={productData}
              attribute={relationshipAttributes}
              onUpdate={handleChange}
            />
          )}
          {attributes.filter((a) => readOnly || sellerOfferMode ? (readOnly || a.isOffer === true) : !isRelationshipAttribute(a)).map((a) => {
            if (readOnly) {
              return (
                <ReadOnlyAttributeField
                  key={a.id}
                  attribute={a}
                  value={productData[normalizeCode(a.code)] ?? productData.attributes?.[normalizeCode(a.code)]}
                />
              );
            }
            if (sellerOfferMode) {
              return (
                <div key={a.id}>
                  <AttributeField
                    productId={productId}
                    attribute={a}
                    field={offerValues[normalizeCode(a.code)]}
                    handleAttributeChange={onOfferChange ?? handleChange}
                    units={units}
                    sellerMode={sellerMode}
                  />
                </div>
              );
            }
            return (
              <div key={a.id}>
                <AttributeField
                  productId={productId}
                  attribute={a}
                  field={productData[normalizeCode(a.code)]}
                  handleAttributeChange={handleChange}
                  units={units}
                  sellerMode={sellerMode}
                />
              </div>
            );
          })}
          {groupErrors.length > 0 && (
            <Alert severity="error" className="mt-3">
              <ul className="list-disc pl-4">
                {groupErrors.map((error, index) => (
                  <li key={index}>{error}</li>
                ))}
              </ul>
            </Alert>
          )}
          {children?.length > 0 &&
            children.map((child) => (
              <GroupRenderer
                key={child.id}
                group={child}
                productId={productId}
                productData={productData}
                validationErrors={validationErrors}
                handleChange={handleChange}
                units={units}
                sellerMode={sellerMode}
                readOnly={readOnly}
                sellerOfferMode={sellerOfferMode}
                offerValues={offerValues}
                onOfferChange={onOfferChange}
              />
            ))}
        </div>
      </section>
    );
  },
  (prev, next) => {
    if (prev.productId !== next.productId) return false;
    if (prev.units !== next.units) return false;
    if (prev.handleChange !== next.handleChange) return false;
    if (prev.group.id !== next.group.id) return false;
    if (prev.sellerMode !== next.sellerMode) return false;
    if (prev.readOnly !== next.readOnly) return false;
    if (prev.sellerOfferMode !== next.sellerOfferMode) return false;
    if (prev.offerValues !== next.offerValues) return false;
    if (prev.onOfferChange !== next.onOfferChange) return false;

    const relevantKeys = getGroupRelevantKeys(prev.group);
    for (const key of relevantKeys) {
      if (prev.productData[key] !== next.productData[key]) return false;
    }
    const prevGroupErrors = prev.validationErrors[prev.group.id] || [];
    const nextGroupErrors = next.validationErrors[next.group.id] || [];
    if (prevGroupErrors.length !== nextGroupErrors.length) return false;
    if (prevGroupErrors.some((e, i) => e !== nextGroupErrors[i])) return false;

    return true;
  },
);
GroupRenderer.displayName = "GroupRenderer";

type SellerOfferVariantValues = { attributes: Record<string, any> };

function offerRowLabel(variant: Record<string, any>, index: number): string {
  const excluded = new Set([
    "_id", "variantId", "sku", "price", "listPrice", "quantity", "reserved",
    "images", "mainImage", "productCode", "normalizedBarcode", "lowStockThreshold",
  ]);
  const values = Object.entries(variant ?? {})
    .filter(([key, value]) => !excluded.has(normalizeCode(key)) && value != null && value !== "")
    .map(([, value]) => String(value));
  return values.join(" / ") || `Variant ${index + 1}`;
}

/** Convert category-defined offer values to the SellerListing core fields. */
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

function filterSellerOfferGroups(
  groups: GroupNode[],
  hasVariants: boolean,
  variantOffer: boolean,
): GroupNode[] {
  return groups
    .map((group) => ({
      ...group,
      attributes: (group.attributes ?? []).filter((attribute) =>
        attribute.isOffer === true &&
        (hasVariants
          ? variantOffer
            ? attribute.isVariantAttribute === true
            : attribute.isVariantAttribute !== true
          : !variantOffer),
      ),
      children: filterSellerOfferGroups(group.children ?? [], hasVariants, variantOffer),
    }))
    .filter((group) => group.attributes.length > 0 || group.children.length > 0);
}

function countGroupAttributes(groups: GroupNode[]): number {
  return groups.reduce(
    (count, group) => count + group.attributes.length + countGroupAttributes(group.children ?? []),
    0,
  );
}

function SellerOfferFields({
  productId,
  productData,
  steps,
  hasVariants,
  variants,
  selectedVariantIds,
  protectedVariantIds,
  showVariantSelector,
  units,
  value,
  onChange,
}: {
  productId: string;
  productData: Record<string, any>;
  steps: AttributeSetStep[];
  hasVariants: boolean;
  variants: Record<string, any>[];
  selectedVariantIds: string[];
  protectedVariantIds: string[];
  showVariantSelector: boolean;
  units: any[];
  value: {
    attributes: Record<string, any>;
    variants: Record<string, SellerOfferVariantValues>;
    selectedVariantIds: string[];
  };
  onChange: (next: any) => void;
}) {
  const updateRootAttribute = (code: string, nextValue: any) => {
    onChange({ ...value, attributes: { ...value.attributes, [normalizeCode(code)]: nextValue } });
  };
  const updateVariantAttribute = (variantId: string, code: string, nextValue: any) => {
    const previous = value.variants[variantId] ?? { attributes: {} };
    onChange({
      ...value,
      variants: {
        ...value.variants,
        [variantId]: {
          ...previous,
          attributes: { ...previous.attributes, [normalizeCode(code)]: nextValue },
        },
      },
    });
  };
  const toggleVariant = (variantId: string, selected: boolean) => {
    const nextSelected = new Set(value.selectedVariantIds);
    if (selected) nextSelected.add(variantId);
    else nextSelected.delete(variantId);
    onChange({ ...value, selectedVariantIds: Array.from(nextSelected) });
  };

  const renderOfferGroups = (attributes: Record<string, any>, variantOffer: boolean, keyPrefix: string) =>
    steps.map((step) => {
      const groups = filterSellerOfferGroups(step.groups, hasVariants, variantOffer);
      if (groups.length === 0) return null;
      const update = (code: string, nextValue: any) => {
        if (!variantOffer) {
          updateRootAttribute(code, nextValue);
          return;
        }
        const variantId = keyPrefix;
        updateVariantAttribute(variantId, code, nextValue);
      };
      return (
        <div key={`${keyPrefix}-${step.id}`} className="space-y-3">
          {steps.length > 1 && <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{step.title}</h3>}
          {groups.map((group) => (
            <GroupRenderer
              key={`${keyPrefix}-${group.id}`}
              group={group}
              productId={productId}
              productData={productData}
              validationErrors={{}}
              handleChange={update}
              units={units}
              sellerMode
              sellerOfferMode
              offerValues={attributes}
              onOfferChange={update}
            />
          ))}
        </div>
      );
    });

  const rootOfferCount = steps.reduce(
    (count, step) => count + countGroupAttributes(filterSellerOfferGroups(step.groups, hasVariants, false)),
    0,
  );
  const variantOfferCount = steps.reduce(
    (count, step) => count + countGroupAttributes(filterSellerOfferGroups(step.groups, hasVariants, true)),
    0,
  );

  return (
    <section className="space-y-4 rounded-xl border border-border bg-card p-4">
      <div>
        <h2 className="text-sm font-semibold">Your store offer</h2>
        <p className="mt-1 text-xs text-muted-foreground">Complete the offer fields configured for this category.</p>
      </div>
      {!hasVariants ? (
        <div className="space-y-3">
          {renderOfferGroups(value.attributes, false, "root")}
          {rootOfferCount === 0 && <p className="text-sm text-muted-foreground">No seller offer attributes are configured for this category.</p>}
        </div>
      ) : variants.length === 0 ? (
        <p className="text-sm text-muted-foreground">Add at least one variant before entering its offer.</p>
      ) : (
        <div className="space-y-3">
          {renderOfferGroups(value.attributes, false, "root")}
          {rootOfferCount === 0 && <p className="text-sm text-muted-foreground">No shared seller offer fields are configured for this category.</p>}
          {showVariantSelector ? (
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Variants your store will offer</legend>
              {variants.map((variant, index) => {
                const variantId = String(variant.variantId ?? variant._id ?? variant.sku ?? `variant-${index}`);
                const selected = selectedVariantIds.includes(variantId);
                const protectedByOrders = selected && protectedVariantIds.includes(variantId);
                return (
                  <label key={variantId} className={`flex items-center gap-3 rounded-lg border border-border px-3 py-2.5 ${protectedByOrders ? "cursor-not-allowed opacity-70" : "cursor-pointer"}`}>
                    <input
                      type="checkbox"
                      checked={selected}
                      onChange={(event) => toggleVariant(variantId, event.target.checked)}
                      disabled={protectedByOrders}
                      className="h-4 w-4 accent-primary"
                    />
                    <span className="min-w-0 flex-1 text-sm">{offerRowLabel(variant, index)}</span>
                    <span className="text-xs text-muted-foreground">{protectedByOrders ? "Open orders" : selected ? "Offered" : "Not offered"}</span>
                  </label>
                );
              })}
            </fieldset>
          ) : (
            <p className="text-sm font-medium">Selected variants</p>
          )}
          {selectedVariantIds.length === 0 && (
            <p className="text-sm text-muted-foreground">
              {showVariantSelector ? "Select at least one variant to offer from your store." : "Go to the Variants step and select at least one variant to offer."}
            </p>
          )}
          {variants.map((variant, index) => {
            const variantId = String(variant.variantId ?? variant._id ?? variant.sku ?? `variant-${index}`);
            if (!selectedVariantIds.includes(variantId)) return null;
            const offer = value.variants[variantId] ?? { attributes: {} };
            return (
              <div key={variantId} className="space-y-3 rounded-lg border border-border p-3">
                <h3 className="text-sm font-medium">{offerRowLabel(variant, index)}</h3>
                {renderOfferGroups(offer.attributes, true, variantId)}
                {variantOfferCount === 0 && <p className="text-sm text-muted-foreground">No variant offer attributes are configured for this category.</p>}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

// ------------------------------------------------------------------
// Legacy compatibility shim
// ------------------------------------------------------------------
function flattenStructuredFields(
  data: Record<string, any>,
): Record<string, any> {
  const result = { ...data };

  if (Array.isArray(result.specifications)) {
    const flattenSpecs = (specs: any[]) => {
      for (const group of specs) {
        if (Array.isArray(group.attributes)) {
          for (const attr of group.attributes) {
            if (attr?.k && attr.v !== undefined) result[attr.k] = attr.v;
          }
        }
        if (Array.isArray(group.groups)) flattenSpecs(group.groups);
      }
    };
    flattenSpecs(result.specifications);
  }
  return result;
}

// ------------------------------------------------------------------
// Main Component
// ------------------------------------------------------------------
interface ProductFormProps {
  productId?: string;
  initialCategoryId?: string;
  sellerMode?: boolean;
  sellerReviewMode?: boolean;
  sellerEditRequestMode?: boolean;
  sellerReturnPath?: string;
}

const ProductForm: React.FC<ProductFormProps> = ({
  productId: initialProductId,
  initialCategoryId,
  sellerMode = false,
  sellerReviewMode = false,
  sellerEditRequestMode = false,
  sellerReturnPath = "/catalog/products",
}) => {
  const router = useRouter();
  // Admin and seller share one canonical product route; no seller-prefixed
  // duplicate routes exist anymore.
  const sellerProductPath = (id: string) =>
    `/catalog/products/list/${encodeURIComponent(id)}`;

  const [productId] = useState<string>(
    () => initialProductId || getOrCreateNewProductDraftKey(),
  );

  const [productData, setProductData] = useState<Record<string, any>>({});
  const [loading, setLoading] = useState(false);
  const [isFetchingAttributes, setIsFetchingAttributes] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [currentStep, setCurrentStep] = useState(0);
  const [steps, setSteps] = useState<AttributeSetStep[]>([]);
  const [validationErrors, setValidationErrors] = useState<{
    [key: string]: string[];
  }>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [units, setUnits] = useState<any[]>([]);
  const [isCancelDialogOpen, setIsCancelDialogOpen] = useState(false);
  const [sellerListing, setSellerListing] = useState<any>(null);
  const [sellerCanList, setSellerCanList] = useState(true);
  const [sellerReviewNote, setSellerReviewNote] = useState("");
  const [sellerEditRequestStatus, setSellerEditRequestStatus] = useState("");
  const [sellerOffer, setSellerOffer] = useState({
    attributes: {} as Record<string, any>,
    variants: {} as Record<string, SellerOfferVariantValues>,
    selectedVariantIds: [] as string[],
  });
  const isSellerExistingProduct = sellerMode && Boolean(initialProductId);
  const isSellerCatalogMode = sellerMode || sellerReviewMode || sellerEditRequestMode;


  const currentStepRef = useRef(currentStep);
  const stepperViewportRef = useRef<HTMLDivElement | null>(null);

  const clearNewProductSession = useCallback(() => {
    if (initialProductId) return;
    clearNewProductDraftKey();
  }, [initialProductId]);

  // ---------------- Draft auto-save ---------------- //
  useEffect(() => {
    if (isSellerCatalogMode) return;
    if (Object.keys(productData).length === 0) return;
    const timer = setTimeout(async () => {
      try {
        await saveProductDraft(productId, productData);
      } catch {
        /* silent */
      }
    }, 800);
    return () => clearTimeout(timer);
  }, [productData, productId, isSellerCatalogMode]);

  // ---------------- Load product & draft ---------------- //
  useEffect(() => {
    const loadData = async () => {
      try {
        setLoading(true);
        let data: Record<string, any> = {};

        if (initialProductId) {
          if (sellerMode) {
            const result = await getSellerCatalogProduct(initialProductId);
            if (result?.product) {
              data = result.product;
              setSellerListing(result.listing ?? null);
              setSellerCanList(result.canList !== false);
              const listing = result.listing ?? {};
              const variantOffers: Record<string, SellerOfferVariantValues> = {};
              const selectedVariantIds: string[] = [];
              for (const [index, variant] of (data.variants ?? []).entries()) {
                const id = String(variant.variantId ?? variant._id ?? variant.sku ?? `variant-${index}`);
                const saved = (listing.variants ?? []).find((offer: any) => String(offer.variantId) === id);
                if (saved && saved.isActive !== false) selectedVariantIds.push(id);
                variantOffers[id] = {
                  attributes: {
                    ...(saved?.attributes ?? {}),
                    price: saved?.price == null ? "" : String(saved.price),
                    quantity: saved?.quantity == null ? "" : String(saved.quantity),
                    sellerSku: saved?.sku ?? "",
                  },
                };
              }
              setSellerOffer({
                attributes: {
                  ...(listing.attributes ?? {}),
                  price: listing.price == null ? "" : String(listing.price),
                  quantity: listing.quantity == null ? "" : String(listing.quantity),
                  sellerSku: listing.sellerSku ?? "",
                },
                variants: variantOffers,
                selectedVariantIds,
              });
            } else {
              setError("Failed to load catalog product");
              toast.error("Failed to load catalog product");
            }
          } else if (sellerReviewMode) {
            const result = await getSellerCatalogProduct(initialProductId);
            if (result?.product && result.canEditProduct === true) {
              data = result.product;
              setSellerReviewNote(String(result.reviewNote ?? result.product.reviewNote ?? ""));
            } else {
              setError("This product is not waiting for an edit from your store.");
              return;
            }
          } else if (sellerEditRequestMode) {
            const result = await getSellerProductEditRequest(initialProductId);
            if (result?.product) {
              data = { ...result.product, ...(result.request?.changes ?? {}) };
              setSellerEditRequestStatus(String(result.request?.status ?? ""));
              setSellerReviewNote(String(result.request?.reviewNote ?? ""));
            } else {
              setError("This shared product is not available for an edit request.");
              return;
            }
          } else {
            const result = await findProductById(initialProductId);
            if (result && !result.error) {
              data = result;
            } else {
              setError("Failed to load product");
              toast.error("Failed to load product");
            }
          }
        }

        data = flattenStructuredFields(data);

        if (data.productCode) {
          let code = data.productCode;
          if (Array.isArray(code) && code.length > 0) code = code[0];
          if (code && typeof code === "object") {
            data.type = code.type || "";
            data.value = code.value || "";
          }
        }
        if (data.variantValues) {
          data.variantValues = normalizeVariantValues(data.variantValues);
        }

        const draft = isSellerCatalogMode ? null : await getProductDraft(productId);
        if (draft && draft.data) {
          const draftTime = draft.updatedAt
            ? new Date(draft.updatedAt).getTime()
            : 0;
          const productTime = data.updatedAt
            ? new Date(data.updatedAt).getTime()
            : 0;
          const isNewProduct = !initialProductId;
          const shouldUseDraft = isNewProduct || draftTime > productTime;

          if (shouldUseDraft) {
            let draftData: any = { ...draft.data };
            const recreateSourceId = draftData._recreateSourceId;
            delete draftData._id;
            draftData = flattenStructuredFields(draftData);
            if (recreateSourceId !== undefined) {
              draftData._recreateSourceId = recreateSourceId;
            }
            if (draftData.productCode) {
              let code = draftData.productCode;
              if (Array.isArray(code) && code.length > 0) code = code[0];
              if (code && typeof code === "object") {
                draftData.type = code.type || "";
                draftData.value = code.value || "";
              }
            }
            if (draftData.variantValues) {
              draftData.variantValues = normalizeVariantValues(
                draftData.variantValues,
              );
            }
            data = { ...data, ...draftData };
          } else {
            try {
              await deleteProductDraft(productId);
            } catch {
              /* silent */
            }
          }
        }

        if (initialProductId) data._id = initialProductId;
        if (!data.categoryId && initialCategoryId) {
          data.categoryId = initialCategoryId;
        }

        if (data.categoryId && !(sellerMode && initialProductId)) {
          data.categoryId = toScalarId(data.categoryId) || null;
        }
        if (data.brand && !(sellerMode && initialProductId)) {
          data.brand = toScalarId(data.brand) || null;
        }
        if (Array.isArray(data.carrier) && !(sellerMode && initialProductId)) {
          data.carrier = toScalarId(data.carrier) || null;
        }

        data.status = data.status ? data.status.trim().toLowerCase() : "draft";

        if (Array.isArray(data.images)) {
          data.images = data.images.map((img) =>
            typeof img === "string" ? img : "",
          );
        }

        data.hasVariants =
          isEnabledFlag(data.hasVariants) ||
          (Array.isArray(data.variants) && data.variants.length > 0);

        setProductData(data);
      } catch (err) {
        console.error("Error loading product data:", err);
        setError("Failed to load data");
        toast.error("Failed to load data");
      } finally {
        setLoading(false);
      }
    };
    loadData();
  }, [initialProductId, productId, initialCategoryId, sellerMode, sellerReviewMode, sellerEditRequestMode, isSellerCatalogMode]);

  // ---------------- Fetch attribute sets ---------------- //
  useEffect(() => {
    const fetchAttributeSets = async () => {
      const categoryId = toScalarId(productData.categoryId);
      if (!categoryId) {
        setSteps([]);
        return;
      }
      try {
        setIsFetchingAttributes(true);
        setError(null);

        const sets = isSellerCatalogMode
          ? (await api.get(`/catalog/categories/${encodeURIComponent(categoryId)}/attribute-sets`)).data?.data ?? []
          : await fetchCategoryAttributeSets(categoryId);

        const sortedSets: AttributeSetStep[] = [...sets]
          .map((s) => ({
            id: s.id,
            title: s.title,
            code: s.code,
            sortOrder: Number.isFinite(Number(s.sortOrder))
              ? Number(s.sortOrder)
              : 0,
            groups: sellerReviewMode || sellerEditRequestMode
              ? removeSellerOfferFields(s.groups as GroupNode[])
              : s.groups as GroupNode[],
          }))
          // Every set configured on the category feeds the wizard, in the
          // order configured on the category.
          .sort(
            (a, b) =>
              a.sortOrder - b.sortOrder || a.id.localeCompare(b.id),
          );

        setSteps(sortedSets);
        setCurrentStep(0);
        setValidationErrors({});
      } catch (err) {
        console.error("Error fetching attribute sets:", err);
        setError("Failed to load product attributes. Please try again.");
        toast.error("Failed to load product attributes.");
        setSteps([]);
      } finally {
        setIsFetchingAttributes(false);
      }
    };
    fetchAttributeSets();
  }, [productData.categoryId, isSellerCatalogMode, sellerReviewMode, sellerEditRequestMode]);

  // ---------------- Fetch units ---------------- //
  useEffect(() => {
    (async () => {
      try {
        const allUnits = await getUnits();
        setUnits(allUnits);
      } catch (err) {
        console.error("Failed to fetch units", err);
      }
    })();
  }, []);

  // ================================================================== //
  // Variants — group-code driven                                       //
  // ================================================================== //
  const hasVariants = isEnabledFlag(productData.hasVariants);
  // Codes of category attributes the admin chose to capture per variant.
  // Unselected isVariantAttribute fields are saved once on the product.
  const [perVariantFieldCodes, setPerVariantFieldCodes] = useState<string[]>([]);
  const variantSelectionInitRef = useRef(false);

  const variantThemes = useMemo(() => {
    const seen = new Set<string>();
    const flagged: AttributeDetail[] = [];

    const walk = (groups: GroupNode[]) => {
      for (const group of groups) {
        for (const attr of group.attributes ?? []) {
          if (attr.isOffer === true) continue;
          // Axis attributes use isVariant only. isVariantAttribute
          // marks per-variant fields, not axes.
          if (attr.isVariant !== true) continue;
          const key = normalizeCode(attr.code);
          if (seen.has(key)) continue;
          seen.add(key);
          flagged.push(attr);
        }
        walk(group.children ?? []);
      }
    };
    // Variant axes are whatever the category sets flag as variant attributes.
    steps.forEach((step) => walk(step.groups));

    // Legacy products may already carry theme codes that no longer have an
    // isVariant flag in the current category. Keep those editable rather than
    // rendering a table with no theme controls.
    const savedThemes = Array.isArray(productData.variantThemes)
      ? productData.variantThemes
      : [];
    for (const rawCode of savedThemes) {
      const code = normalizeCode(String(rawCode));
      if (!code || seen.has(code)) continue;
      const match = steps
        .map((step) => findAttributeByCode(step.groups, code))
        .find(Boolean);
      seen.add(code);
      flagged.push(
        match ?? {
          id: `legacy-theme-${code}`,
          code,
          name: code
            .replace(/([A-Z])/g, " $1")
            .replace(/^./, (c) => c.toUpperCase()),
          type: "text",
          options: [],
          sortOrder: 0,
        },
      );
    }

    return flagged;
  }, [steps, productData.variantThemes]);

  const inventoryGroup = useMemo(
    () => findGroupInSteps(steps, "inventory"),
    [steps],
  );

  const variantAttributeCandidates = useMemo(() => {
    const out: { field: AttributeDetail; groupCode: string }[] = [];
    const seen = new Set<string>();
    const walk = (groups: GroupNode[]) => {
      for (const group of groups) {
        const groupCode = normalizeCode(group.code);
        for (const attr of group.attributes ?? []) {
          if (attr.isOffer === true) continue;
          if (attr.isVariantAttribute !== true) continue;
          if (VARIANT_GROUP_CODES.has(groupCode)) continue;
          const lowerGroup = groupCode.toLowerCase();
          if (lowerGroup === "inventory" || lowerGroup === "productcode") continue;
          const key = normalizeCode(attr.code);
          if (!key || seen.has(key)) continue;
          seen.add(key);
          out.push({ field: attr, groupCode });
        }
        walk(group.children ?? []);
      }
    };
    steps.forEach((step) => walk(step.groups));
    return out;
  }, [steps]);

  // Product code fields are per-variant by definition when variants exist.
  const forcedVariantFields = useMemo(() => {
    const group = findGroupInSteps(steps, "productCode");
    return (group?.attributes ?? []).filter((attr) => attr.isOffer !== true);
  }, [steps]);

  const variantFields = useMemo(() => {
    const seen = new Set<string>();
    const out: AttributeDetail[] = [];
    const add = (attr: AttributeDetail) => {
      const key = normalizeCode(attr?.code);
      if (!key || seen.has(key)) return;
      seen.add(key);
      out.push(attr);
    };

    // Inventory attributes (quantity, lowStockThreshold, …) are per-variant.
    // Accept the historical misspelling ("lowStockTresholds") too.
    const INVENTORY_ALIASES: Record<string, string> = {
      quantity: "quantity",
      qty: "quantity",
      lowstockthreshold: "lowStockThreshold",
      lowstockthresholds: "lowStockThreshold",
      lowstocktreshold: "lowStockThreshold",
      lowstocktresholds: "lowStockThreshold",
    };
    (inventoryGroup?.attributes ?? []).forEach((attr) => {
      if ((sellerMode || sellerReviewMode || sellerEditRequestMode) && attr.isOffer === true) return;
      const canonical =
        INVENTORY_ALIASES[normalizeCode(attr.code)] ?? attr.code;
      add({ ...attr, code: canonical });
    });

    forcedVariantFields.forEach((attr) => add(attr));

    const selectedCodes = new Set(perVariantFieldCodes);
    const walk = (groups: GroupNode[]) => {
      for (const group of groups) {
        for (const attr of group.attributes ?? []) {
          if (attr.isVariantAttribute !== true) continue;
          if (attr.isOffer === true) continue;
          const key = normalizeCode(attr.code);
          if (hasVariants && !selectedCodes.has(key)) continue;
          add(attr);
        }
        walk(group.children ?? []);
      }
    };
    steps.forEach((step) => walk(step.groups));

    return out;
  }, [
    steps,
    inventoryGroup,
    forcedVariantFields,
    perVariantFieldCodes,
    hasVariants,
    sellerMode,
    sellerReviewMode,
    sellerEditRequestMode,
  ]);

  // Default every flagged attribute to per-variant on new products; for saved
  // products, only fields actually present in variant rows stay per-variant.
  useEffect(() => {
    if (variantSelectionInitRef.current) return;
    if (steps.length === 0) return;
    if (hasVariants && !Array.isArray(productData.variants)) return;
    variantSelectionInitRef.current = true;
    const candidates = variantAttributeCandidates.map(({ field }) =>
      normalizeCode(field.code),
    );
    const rows = Array.isArray(productData.variants) ? productData.variants : [];
    setPerVariantFieldCodes(
      candidates.filter(
        (code) =>
          rows.length === 0 ||
          rows.some((variant: any) => !isEmptyValue(variant?.[code])),
      ),
    );
  }, [
    variantAttributeCandidates,
    steps.length,
    hasVariants,
    productData.variants,
  ]);

  const sellerOfferAttributes = useMemo(() => {
    const out: AttributeDetail[] = [];
    const seen = new Set<string>();
    const walk = (groups: GroupNode[]) => {
      for (const group of groups) {
        for (const attribute of group.attributes ?? []) {
          const key = normalizeCode(attribute.code);
          if (attribute.isOffer !== true || !key || seen.has(key)) continue;
          seen.add(key);
          out.push(attribute);
        }
        walk(group.children ?? []);
      }
    };
    steps.forEach((step) => walk(step.groups));
    return out;
  }, [steps]);

  const hasVariantConfig =
    variantThemes.length > 0 ||
    variantAttributeCandidates.length > 0 ||
    (sellerMode && sellerOfferAttributes.some((field) => field.isVariantAttribute === true));

  // ------------------------------------------------------------------ //
  // Build renderable steps                                             //
  // ------------------------------------------------------------------ //
  const renderSteps = useMemo<RenderStep[]>(() => {
    const attributeSteps: AttributeStep[] = steps
      .filter(
        (step) =>
          isSellerExistingProduct || !(
            hasVariants && normalizeCode(step.code) === "inventory"
          ),
      )
      .map<AttributeStep>((step) => ({
        kind: "attributes",
        id: step.id,
        title: step.title,
        sortOrder: step.sortOrder,
        groups: stripVariantGroups(
          step.groups,
          hasVariants,
          new Set(variantThemes.map((attr) => normalizeCode(attr.code))),
          new Set(perVariantFieldCodes),
        ),
      }))
      .filter((s) => isSellerExistingProduct || s.groups.length > 0);

    const list: RenderStep[] = [...attributeSteps];

    // Keep the step mounted whenever variants are enabled. If no axes are
    // configured yet, VariantsManager shows guidance instead of the step
    // disappearing and shifting the wizard.
    if (hasVariants) {
      list.push({
        kind: "variants",
        id: VARIANTS_STEP_ID,
        title: "Variants",
        sortOrder: 2000,
      });
    }

    if (sellerMode) {
      list.push({ kind: "seller-offer", id: SELLER_OFFER_STEP_ID, title: "Your offer", sortOrder: 3000 });
    }

    return list.sort(
      (a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id),
    );
  }, [steps, hasVariants, hasVariantConfig, variantThemes, perVariantFieldCodes, sellerMode, isSellerExistingProduct]);

  useEffect(() => {
    if (currentStep >= renderSteps.length && renderSteps.length > 0) {
      setCurrentStep(renderSteps.length - 1);
    } else if (renderSteps.length === 0 && currentStep !== 0) {
      setCurrentStep(0);
    }
  }, [renderSteps.length, currentStep]);

  useEffect(() => {
    currentStepRef.current = currentStep;
  }, [currentStep]);

  useEffect(() => {
    const container = stepperViewportRef.current;
    if (!container) return;
    const active = container.querySelector<HTMLElement>(
      ".MuiStep-root.Mui-active",
    );
    if (!active) return;
    const target =
      active.offsetLeft - container.clientWidth / 2 + active.clientWidth / 2;
    container.scrollTo({ left: Math.max(0, target), behavior: "smooth" });
  }, [currentStep, renderSteps.length]);

  // ---------------- Toggle handler ---------------- //
  const handleToggleVariants = useCallback((enabled: boolean) => {
    setProductData((prev) => {
      const next: Record<string, any> = { ...prev, hasVariants: enabled };
      if (!enabled) {
        // When variant mode is turned off, keep the first row's shared
        // category values on the product. These fields are rendered in the
        // product form again when hasVariants is false.
        const firstVariant = Array.isArray(prev.variants) ? prev.variants[0] : null;
        if (firstVariant && typeof firstVariant === "object") {
          [...variantThemes, ...variantFields].forEach((field) => {
            const code = normalizeCode(field.code);
            const value = firstVariant[code];
            if (code && value !== undefined && value !== null && value !== "") {
              next[code] = value;
            }
          });
        }
        delete next.variants;
        delete next.variantThemes;
        delete next.variantValues;
      }
      return next;
    });

    if (!enabled) {
      setValidationErrors((prev) => {
        if (!("variants" in prev)) return prev;
        const next = { ...prev };
        delete next["variants"];
        return next;
      });
    }
  }, [variantFields, variantThemes]);

  const handleTogglePerVariantField = useCallback(
    (code: string, active: boolean) => {
      setPerVariantFieldCodes((previous) =>
        active
          ? previous.includes(code)
            ? previous
            : [...previous, code]
          : previous.filter((item) => item !== code),
      );
      if (!active) {
        // Keep the value currently being edited for the first combination as
        // the shared product-level value when it becomes shared.
        setProductData((previous) => {
          const first = Array.isArray(previous.variants)
            ? previous.variants[0]
            : null;
          if (!first || typeof first !== "object") return previous;
          const value = (first as any)[code];
          if (value === undefined || value === null || value === "") {
            return previous;
          }
          return { ...previous, [code]: value };
        });
      }
    },
    [],
  );

  // When variants are switched on (or a product with variants loads with no
  // rows), seed one combination from the current product values. It represents
  // the product as it exists before the user starts adding more combinations.
  const hasVariantsRef = useRef(false);
  useEffect(() => {
    const wasEnabled = hasVariantsRef.current;
    hasVariantsRef.current = hasVariants;
    if (!hasVariants || wasEnabled) return;
    if (Array.isArray(productData.variants) && productData.variants.length > 0) {
      return;
    }

    const single: Record<string, any> = {};
    let axisCount = 0;
    variantThemes.forEach((attr) => {
      const code = normalizeCode(attr.code);
      const value = productData[code];
      if (
        code &&
        value !== undefined &&
        value !== null &&
        String(value).trim() !== ""
      ) {
        single[code] = value;
        axisCount += 1;
      }
    });
    // If there are no axes yet, still create one row when there are
    // per-variant fields so the user can edit them (images, sku, …).
    if (axisCount === 0 && variantFields.length === 0) return;

    variantFields.forEach((field) => {
      const code = normalizeCode(field.code);
      if (code && productData[code] !== undefined) {
        single[code] = productData[code];
      }
    });

    setProductData((prev) => {
      if (Array.isArray(prev.variants) && prev.variants.length > 0) return prev;
      return {
        ...prev,
        variants: [single],
        variantThemes: variantThemes.map((attr) => normalizeCode(attr.code)),
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasVariants]);

  // ---------------- Validation ---------------- //
  const validateGroup = (group: GroupNode): string[] => {
    const errors: string[] = [];
    group.attributes.forEach((attr) => {
      if (!attr.isRequired) return;
      const camelCode = normalizeCode(attr.code);
      if (isEmptyValue(productData[camelCode])) {
        errors.push(`${attr.name} is required`);
      }
    });

    if (normalizeCode(group.code) === "productCode") {
      const typeAttr = group.attributes.find(
        (a) => normalizeCode(a.code) === "type",
      );
      const valueAttr = group.attributes.find(
        (a) => normalizeCode(a.code) === "value",
      );
      if (typeAttr && valueAttr) {
        const codeType = productData.type;
        const codeValue = productData.value;
        if (!isEmptyValue(codeType) && !isEmptyValue(codeValue)) {
          if (!isValidBarcode(codeValue, codeType)) {
            errors.push(
              `${valueAttr.name} is not a valid ${codeType} barcode.`,
            );
          }
        }
      }
    }
    return errors;
  };

  const validateVariants = (): string[] => {
    const errors: string[] = [];
    if (isSellerExistingProduct) return errors;
    if (!hasVariants) return errors;
    const variants = productData.variants || [];
    if (variants.length === 0) return ["Add at least one variant"];
    if (variantFields.length === 0) return errors;

    const required = variantFields.filter((field) => field.isRequired);

    variants.forEach((variant: any, index: number) => {
      required.forEach((field) => {
        const camelCode = normalizeCode(field.code);
        if (isEmptyValue(variant[camelCode])) {
          errors.push(`Variant #${index + 1}: ${field.name} is required`);
        }
      });
    });
    return errors;
  };

  const sellerRootOfferFields = useMemo(
    () => sellerOfferAttributes.filter((field) => !hasVariants || field.isVariantAttribute !== true),
    [sellerOfferAttributes, hasVariants],
  );
  const sellerVariantOfferFields = useMemo(
    () => hasVariants ? sellerOfferAttributes.filter((field) => field.isVariantAttribute === true) : [],
    [sellerOfferAttributes, hasVariants],
  );

  const validateSellerOffer = (): string[] => {
    const errors: string[] = [];
    for (const field of sellerRootOfferFields) {
      if (field.isRequired && isEmptyValue(sellerOffer.attributes[normalizeCode(field.code)])) {
        errors.push(`${field.name} is required.`);
      }
    }
    if (hasVariants) {
      const variants = Array.isArray(productData.variants) ? productData.variants : [];
      if (variants.length === 0) errors.push("Add at least one product variant.");
      const selectedIds = new Set(sellerOffer.selectedVariantIds);
      const offeredVariants = variants.filter((variant: any, index: number) => {
        const id = String(variant.variantId ?? variant._id ?? variant.sku ?? `variant-${index}`);
        return selectedIds.has(id);
      });
      if (variants.length > 0 && offeredVariants.length === 0) {
        errors.push("Select at least one variant for your store offer.");
      }
      offeredVariants.forEach((variant: any, index: number) => {
        const originalIndex = variants.indexOf(variant);
        const id = String(variant.variantId ?? variant._id ?? variant.sku ?? `variant-${originalIndex}`);
        const variantValues = sellerOffer.variants[id]?.attributes ?? {};
        const offerValues = {
          ...sellerOffer.attributes,
          ...Object.fromEntries(Object.entries(variantValues).filter(([, value]) => value !== "" && value != null)),
        };
        const core = sellerOfferCore(offerValues);
        if (!Number.isFinite(core.price) || core.price <= 0) {
          errors.push(`Variant ${originalIndex + 1} is missing a valid configured offer price.`);
        }
        if (!Number.isInteger(core.quantity) || core.quantity < 0 || !String(offerValues.quantity ?? "").trim()) {
          errors.push(`Variant ${originalIndex + 1} is missing a valid configured stock value.`);
        }
        for (const field of sellerVariantOfferFields) {
          if (field.isRequired && isEmptyValue(variantValues[normalizeCode(field.code)])) {
            errors.push(`Variant ${originalIndex + 1}: ${field.name} is required.`);
          }
        }
      });
    } else {
      const core = sellerOfferCore(sellerOffer.attributes);
      if (!Number.isFinite(core.price) || core.price <= 0) errors.push("Complete the category-configured offer price.");
      if (!Number.isInteger(core.quantity) || core.quantity < 0 || !String(sellerOffer.attributes.quantity ?? "").trim()) errors.push("Complete the category-configured stock field.");
    }
    return errors;
  };

  const validateAllSteps = (): {
    ok: boolean;
    errors: Record<string, string[]>;
  } => {
    const allErrors: { [key: string]: string[] } = {};
    let hasErrors = false;

    for (const step of renderSteps) {
      if (step.kind === "seller-offer") {
        const errs = validateSellerOffer();
        if (errs.length > 0) {
          allErrors[step.id] = errs;
          hasErrors = true;
        }
      } else if (step.kind === "variants") {
        const errs = validateVariants();
        if (errs.length > 0) {
          allErrors["variants"] = errs;
          hasErrors = true;
        }
      } else if (!isSellerExistingProduct) {
        for (const group of step.groups) {
          const errs = validateGroup(group);
          if (errs.length > 0) {
            allErrors[group.id] = errs;
            hasErrors = true;
          }
        }
      }
    }

    setValidationErrors(allErrors);
    if (hasErrors) {
      toast.error("Please fix the validation errors before saving.");
    }
    return { ok: !hasErrors, errors: allErrors };
  };

  const validateCurrentStep = (): boolean => {
    if (currentStep >= renderSteps.length) return true;
    const step = renderSteps[currentStep];
    if (!step) return true;
    const newErrors = { ...validationErrors };
    let hasErrors = false;

    if (step.kind === "seller-offer") {
      const errs = validateSellerOffer();
      if (errs.length > 0) {
        newErrors[step.id] = errs;
        hasErrors = true;
      } else {
        delete newErrors[step.id];
      }
    } else if (step.kind === "variants") {
      const variantErrors = validateVariants();
      if (variantErrors.length > 0) {
        newErrors["variants"] = variantErrors;
        hasErrors = true;
      } else {
        delete newErrors["variants"];
      }
    } else if (!isSellerExistingProduct) {
      step.groups.forEach((group) => {
        const errs = validateGroup(group);
        if (errs.length > 0) {
          newErrors[group.id] = errs;
          hasErrors = true;
        } else {
          delete newErrors[group.id];
        }
      });
    }

    setValidationErrors(newErrors);
    if (hasErrors) {
      toast.error("Please fix the errors on this step before continuing.");
      return false;
    }
    return true;
  };

  // ---------------- Navigation ---------------- //
  const handleNext = () => {
    if (validateCurrentStep() && currentStep < renderSteps.length - 1) {
      setCurrentStep(currentStep + 1);
    }
  };
  const handlePrev = () => {
    if (currentStep > 0) setCurrentStep(currentStep - 1);
  };

  // ---------------- Change handler ---------------- //
  const handleChange = useCallback(
    (field: string, value: any) => {
      const camelField = normalizeCode(field);
      setProductData((prev) => {
        if (camelField !== "variants" || !Array.isArray(value)) {
          return { ...prev, [camelField]: value };
        }
        const previousVariants = Array.isArray(prev.variants) ? prev.variants : [];
        const variants = value.map((variant: any, index: number) => ({
          ...variant,
          variantId: String(variant?.variantId ?? previousVariants[index]?.variantId ?? (
            typeof crypto !== "undefined" && "randomUUID" in crypto
              ? crypto.randomUUID()
              : `variant-${Date.now()}-${index}`
          )),
        }));
        return { ...prev, variants };
      });

      const step = renderSteps[currentStepRef.current];
      if (step && step.kind === "attributes") {
        const group = step.groups.find((g) =>
          g.attributes.some((a) => normalizeCode(a.code) === camelField),
        );
        if (group) {
          setValidationErrors((prev) => {
            const next = { ...prev };
            delete next[group.id];
            return next;
          });
        }
      }
      if (camelField === "variants") {
        setValidationErrors((prev) => {
          const next = { ...prev };
          delete next["variants"];
          return next;
        });
      }
    },
    [renderSteps],
  );

  // ---------------- Submit ---------------- //
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (currentStep !== renderSteps.length - 1) {
      handleNext();
      return;
    }

    if (!sellerMode && !String(productData.name ?? "").trim()) {
      setError("Product name is required.");
      setCurrentStep(0);
      return;
    }

    const { ok, errors } = validateAllSteps();
    if (!ok) {
      let firstErrorStep = 0;
      for (let i = 0; i < renderSteps.length; i++) {
        const step = renderSteps[i];
        const stepHasError =
          step.kind === "seller-offer"
            ? (errors[step.id]?.length ?? 0) > 0
            : step.kind === "variants"
            ? (errors["variants"]?.length ?? 0) > 0
            : step.groups.some((g) => (errors[g.id]?.length ?? 0) > 0);
        if (stepHasError) {
          firstErrorStep = i;
          break;
        }
      }
      setCurrentStep(firstErrorStep);
      return;
    }

    const existingId =
      initialProductId ||
      (typeof productData._id === "string" ? productData._id : "");
    const isUpdate = Boolean(existingId);

    const toastId = toast.loading(
      isUpdate ? "Updating product..." : "Creating product...",
    );
    setIsSubmitting(true);

    try {
      if (sellerMode) {
        if (isSellerExistingProduct) {
          const rootCore = sellerOfferCore(sellerOffer.attributes);
          const variants = hasVariants
            ? (Array.isArray(productData.variants) ? productData.variants : []).map((variant: any, index: number) => {
                const variantId = String(variant.variantId ?? variant._id ?? variant.sku ?? `variant-${index}`);
                if (!sellerOffer.selectedVariantIds.includes(variantId)) return null;
                const variantValues = sellerOffer.variants[variantId]?.attributes ?? {};
                const mergedValues = {
                  ...sellerOffer.attributes,
                  ...Object.fromEntries(Object.entries(variantValues).filter(([, value]) => value !== "" && value != null)),
                };
                const core = sellerOfferCore(mergedValues);
                const hasOffer = Number.isFinite(core.price) && core.price > 0 && Number.isInteger(core.quantity) && core.quantity >= 0;
                return hasOffer ? {
                  variantId,
                  price: core.price,
                  quantity: core.quantity,
                  sku: core.sellerSku,
                  attributes: stripSellerOfferCoreAttributes(variantValues),
                } : null;
              }).filter(Boolean)
            : undefined;
          await createSellerListing({
            productId: String(initialProductId),
            price: Number.isFinite(rootCore.price) ? rootCore.price : 0,
            quantity: Number.isInteger(rootCore.quantity) && rootCore.quantity >= 0 ? rootCore.quantity : 0,
            sellerSku: rootCore.sellerSku,
            attributes: stripSellerOfferCoreAttributes(sellerOffer.attributes),
            variants,
          });
          toast.success(sellerListing ? "Your store offer was updated." : "Your store offer is live.", { id: toastId });
        } else {
          const rootCore = sellerOfferCore(sellerOffer.attributes);
          const sharedVariantCodes = new Set(
            variantAttributeCandidates
              .map(({ field }) => normalizeCode(field.code))
              .filter((code) => !perVariantFieldCodes.includes(code)),
          );
          const variants = hasVariants
            ? (Array.isArray(productData.variants) ? productData.variants : []).map((variant: any, index: number) => {
                const variantId = String(variant.variantId ?? variant._id ?? variant.sku ?? `variant-${index}`);
                const productCode = variant.productCode ?? (
                  variant.type && variant.value ? { type: variant.type, value: variant.value } : undefined
                );
                const attributes = Object.fromEntries(
                  Object.entries(variant as Record<string, any>).filter(
                    ([key]) => !sharedVariantCodes.has(normalizeCode(key)),
                  ),
                );
                return { variantId, attributes, productCode };
              })
            : undefined;
          const variantOffers = hasVariants
            ? (Array.isArray(productData.variants) ? productData.variants : []).map((variant: any, index: number) => {
                const variantId = String(variant.variantId ?? variant._id ?? variant.sku ?? `variant-${index}`);
                if (!sellerOffer.selectedVariantIds.includes(variantId)) return null;
                const variantValues = sellerOffer.variants[variantId]?.attributes ?? {};
                const mergedValues = {
                  ...sellerOffer.attributes,
                  ...Object.fromEntries(Object.entries(variantValues).filter(([, value]) => value !== "" && value != null)),
                };
                const core = sellerOfferCore(mergedValues);
                return {
                  variantId,
                  price: core.price,
                  quantity: core.quantity,
                  sellerSku: core.sellerSku,
                  attributes: stripSellerOfferCoreAttributes(variantValues),
                };
              }).filter(Boolean)
            : undefined;
          const productCode = productData.productCode ?? (
            productData.type && productData.value
              ? { type: productData.type, value: productData.value }
              : undefined
          );
          await createSellerCatalogProduct({
            name: String(productData.name ?? "").trim(),
            categoryId: toScalarId(productData.categoryId),
            brandId: toScalarId(productData.brand),
            productCode,
            images: Array.isArray(productData.images) ? productData.images.filter(Boolean) : [],
            description: productData.description ?? "",
            shortDescription: productData.shortDescription ?? "",
            hasVariants,
            productAttributes: productData,
            offerAttributes: stripSellerOfferCoreAttributes(sellerOffer.attributes),
            price: hasVariants ? undefined : rootCore.price,
            quantity: hasVariants ? undefined : rootCore.quantity,
            sellerSku: hasVariants ? undefined : rootCore.sellerSku,
            variants,
            variantOffers,
          });
          toast.success("Product submitted for admin approval. Your offer will be available after approval.", { id: toastId });
        }
        clearNewProductSession();
        router.push(sellerReturnPath);
        return;
      }

      const payload = { ...productData };

      // Promotions are composer-owned; the product form never edits them.
      delete payload.promotions;

      delete payload.specifications;
      payload.status =
        productData.status === "draft" || productData.status === "inactive"
          ? productData.status
          : "active";

      delete payload._id;
      delete payload.Id;
      delete payload.id;

      payload.hasVariants = hasVariants;

      if (!hasVariants) {
        delete payload.variants;
        delete payload.variantThemes;
        delete payload.variantValues;
      } else if (Array.isArray(payload.variants)) {
        // Fields that are no longer per-variant must not linger inside saved
        // variant rows; they are persisted once on the product instead.
        const sharedVariantCodes = new Set(
          variantAttributeCandidates
            .map(({ field }) => normalizeCode(field.code))
            .filter((code) => !perVariantFieldCodes.includes(code)),
        );
        payload.variants = payload.variants.map((variant: any) => {
          if (!variant || typeof variant !== "object") return variant;
          const next = { ...variant };
          for (const code of sharedVariantCodes) {
            delete next[code];
          }
          return next;
        });
      }

      if (payload.categoryId)
        payload.categoryId = toScalarId(payload.categoryId) || null;
      if (payload.brand) payload.brand = toScalarId(payload.brand) || null;
      if (payload.carrier && Array.isArray(payload.carrier)) {
        payload.carrier = toScalarId(payload.carrier) || null;
      }

      if (typeof payload.status === "string") {
        payload.status = payload.status.trim().toLowerCase();
      } else if (Array.isArray(payload.status)) {
        payload.status = (payload.status[0] || "active")
          .toString()
          .trim()
          .toLowerCase();
      }

      if (Array.isArray(payload.variants)) {
        payload.variants = payload.variants.map((variant: any) => {
          if (!variant || typeof variant !== "object") return variant;
          const next = { ...variant };
          if (Array.isArray(next.mainImage))
            next.mainImage = next.mainImage[0] || "";
          if (Array.isArray(next.images))
            next.images = next.images.filter(Boolean);
          return next;
        });
      }

      if (
        payload.variantValues &&
        typeof payload.variantValues === "object" &&
        !Array.isArray(payload.variantValues)
      ) {
        payload.variantValues = Object.entries(payload.variantValues).map(
          ([k, v]) => ({ k, v }),
        );
      }

      if (sellerEditRequestMode && initialProductId) {
        await submitSellerProductEditRequest(initialProductId, payload);
        toast.success("Your product correction request was sent to the admin.", { id: toastId });
        clearNewProductSession();
        router.push("/catalog/products");
        return;
      }

      const res: CreateOrUpdateResult = sellerReviewMode && initialProductId
        ? { success: true, data: await updateSellerCreatedProduct(initialProductId, payload) }
        : isUpdate
          ? await updateProduct(existingId, payload)
          : await createProduct(payload);

      if (res.success) {
        toast.success(
          sellerReviewMode
            ? "Product updates sent to the admin for review."
            : isUpdate
            ? "Product updated successfully!"
            : "Product created successfully!",
          { id: toastId },
        );
        if (!isSellerCatalogMode) {
          try {
            await deleteProductDraft(productId);
          } catch {
            /* silent */
          }
        }
        clearNewProductSession();
        setTimeout(() => router.push("/catalog/products"), 900);
      } else {
        toast.error(res.error || "Failed to save product.", { id: toastId });
      }
    } catch (err) {
      const matchedProduct = (err as any)?.response?.data?.data?.product;
      if (sellerMode && matchedProduct?._id) {
        if ((err as any)?.response?.data?.data?.canList === false) {
          toast.error((err as any)?.response?.data?.error || "A matching product is not currently available for listing.", { id: toastId });
        } else {
          toast.success("A matching catalog product was found. Add your offer to it.", { id: toastId });
          router.push(sellerProductPath(String(matchedProduct._id)));
        }
        return;
      }
      console.error(err);
      toast.error((err as any)?.response?.data?.error || "An unexpected error occurred.", { id: toastId });
    } finally {
      setIsSubmitting(false);
    }
  };

  // ---------------- Cancel ---------------- //
  const handleCancelClick = () => setIsCancelDialogOpen(true);
  const handleConfirmCancel = async () => {
    const toastId = toast.loading("Discarding draft...");
    try {
      if (!isSellerCatalogMode) await deleteProductDraft(productId);
      clearNewProductSession();
      toast.success(isSellerCatalogMode ? "Returned to your catalog." : "Draft discarded", { id: toastId });
    } catch {
      toast.error("Failed to discard draft", { id: toastId });
    } finally {
      setIsCancelDialogOpen(false);
      router.push(sellerMode ? sellerReturnPath : "/catalog/products");
    }
  };

  // ---------------- Early exits ---------------- //
  if (loading) {
    return (
      <div className="mx-auto w-full max-w-4xl overflow-x-clip">
        <div className="overflow-hidden">
          <div className="">
            <div className="h-5 w-40 animate-pulse rounded bg-muted" />
          </div>
          <div className="space-y-3 p-4">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-11 animate-pulse rounded-lg bg-white dark:bg-muted"
              />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (!productData.categoryId && !loading) {
    return (
      <div className="mx-auto w-full max-w-3xl overflow-x-clip">
        <div className="rounded-lg bg-amber-50/60 p-4 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
          {error || "Please select a category first to load product attributes."}
        </div>
        {sellerReviewMode && <button type="button" onClick={() => router.push("/catalog/products")} className="mt-4 rounded-lg border border-border px-4 py-2 text-sm font-medium">Back to catalog</button>}
      </div>
    );
  }

  const activeStep = renderSteps[currentStep];
  const visibleGroups =
    activeStep?.kind === "attributes"
      ? activeStep.groups
      : [];
  const protectedVariantIds = (sellerListing?.variants ?? [])
    .filter((variant: any) => variant.isActive !== false && Number(variant.reserved ?? 0) > 0)
    .map((variant: any) => String(variant.variantId));
  const showVariantsToggle = hasVariantConfig && !isFetchingAttributes;

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-5rem)] w-full max-w-2xl flex-col overflow-x-clip">
      <form
        onSubmit={handleSubmit}
        className="flex flex-1 flex-col overflow-clip text-foreground"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <h1 className="text-sm font-semibold text-foreground">
      {sellerReviewMode ? "Respond to product edit request" : sellerEditRequestMode ? "Suggest a product correction" : sellerMode ? (initialProductId ? "Your store offer" : "Create product and offer") : initialProductId ? "Edit product" : "New product"}
            </h1>
          </div>
          <div className="flex items-center gap-3">
            {!isSellerCatalogMode && !error && (
              <span className="hidden items-center gap-1.5 text-xs text-muted-foreground sm:inline-flex">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                Auto-saved
              </span>
            )}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 py-5">
          {sellerReviewMode && sellerReviewNote && (
            <Alert severity="warning" className="mb-4">
              <strong>Changes requested by the admin:</strong> {sellerReviewNote}
            </Alert>
          )}
          {sellerEditRequestMode && sellerEditRequestStatus === "pending_review" && (
            <Alert severity="info" className="mb-4">
              Your request is waiting for admin review. You can submit another version after the admin asks for changes.
            </Alert>
          )}
          {sellerEditRequestMode && sellerEditRequestStatus === "changes_requested" && sellerReviewNote && (
            <Alert severity="warning" className="mb-4">
              <strong>The admin asked for changes to this request:</strong> {sellerReviewNote}
            </Alert>
          )}
          {error && (
            <div className="mb-4 rounded-lg bg-destructive/10 p-3.5 text-sm text-destructive">
              {error}
            </div>
          )}

          {isSellerExistingProduct && productData._id && (
            <section className="mb-4 rounded-xl border border-border bg-card p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Shared catalog product</p>
              <h2 className="mt-1 text-base font-semibold">{productData.name}</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {[productData.brand?.name ?? productData.brandName, productData.categoryId?.name ?? productData.categoryName, productData.productCode?.value ? `Code ${productData.productCode.value}` : null].filter(Boolean).join(" · ")}
              </p>
              {!sellerCanList && <p className="mt-2 text-xs text-amber-700">This product is inactive, so its offer cannot currently be published.</p>}
            </section>
          )}

          {sellerMode && !initialProductId && showVariantsToggle && (
            <div className="mb-4 flex items-center justify-between rounded-xl border border-border bg-card px-4 py-3">
              <div>
                <p className="text-sm font-medium">This product has variants</p>
                <p className="mt-1 text-xs text-muted-foreground">Define the category-configured variant attributes, then enter offer fields for each variant.</p>
              </div>
              <Switch checked={hasVariants} onChange={(event) => handleToggleVariants(event.target.checked)} />
            </div>
          )}
          {sellerMode && !initialProductId && !isFetchingAttributes && steps.length === 0 && (
            <Alert severity="warning" className="mb-4">This category has no configured attributes. Configure its property before creating products.</Alert>
          )}

          {isFetchingAttributes ? (
            <div className="flex min-h-[200px] items-center justify-center">
              <CircularProgress />
            </div>
          ) : renderSteps.length === 0 ? (
            <div className="rounded-lg bg-white p-4 text-sm text-muted-foreground dark:bg-background">
              {steps.length === 0
                ? "No attribute sets mapped to this category."
                : "No product fields are configured for this category."}
            </div>
          ) : (
            <>
              <div
                ref={stepperViewportRef}
                className="mb-5 w-full overflow-x-auto"
              >
                <Stepper
                  key={`stepper-${renderSteps.length}`}
                  activeStep={Math.min(
                    currentStep,
                    Math.max(0, renderSteps.length - 1),
                  )}
                  className="w-full min-w-max"
                >
                  {renderSteps.map((step) => {
                    const hasError =
                        step.kind === "seller-offer"
                          ? (validationErrors[step.id]?.length ?? 0) > 0
                          : step.kind === "variants"
                        ? (validationErrors["variants"]?.length ?? 0) > 0
                        : step.groups.some(
                            (g) =>
                              validationErrors[g.id] &&
                              validationErrors[g.id].length > 0,
                          );
                    return (
                      <Step key={step.id}>
                        <StepLabel error={hasError}>{step.title}</StepLabel>
                      </Step>
                    );
                  })}
                </Stepper>
              </div>

              <div className="space-y-4">
                {activeStep?.kind === "seller-offer" ? (
                  <div className="space-y-3">
                    {validationErrors[activeStep.id]?.length > 0 && <Alert severity="error"><ul className="list-disc pl-4">{validationErrors[activeStep.id].map((message, index) => <li key={index}>{message}</li>)}</ul></Alert>}
                    <SellerOfferFields
                      productId={productId}
                      productData={productData}
                      steps={steps}
                      hasVariants={hasVariants}
                      variants={Array.isArray(productData.variants) ? productData.variants : []}
                      selectedVariantIds={sellerOffer.selectedVariantIds}
                      protectedVariantIds={protectedVariantIds}
                      showVariantSelector={!isSellerExistingProduct}
                      units={units}
                      value={sellerOffer}
                      onChange={setSellerOffer}
                    />
                  </div>
                ) : activeStep?.kind === "variants" ? (
                  isSellerExistingProduct ? (
                    <SellerVariantReview
                      variants={Array.isArray(productData.variants) ? productData.variants : []}
                      attributes={variantThemes}
                      variantFields={variantFields}
                      selectedVariantIds={sellerOffer.selectedVariantIds}
                      protectedVariantIds={protectedVariantIds}
                      onToggleVariant={(variantId, selected) => setSellerOffer((previous) => {
                        const nextSelected = new Set(previous.selectedVariantIds);
                        if (selected) nextSelected.add(variantId);
                        else nextSelected.delete(variantId);
                        return { ...previous, selectedVariantIds: Array.from(nextSelected) };
                      })}
                    />
                  ) : (
                    <div className="space-y-3">
                      {variantAttributeCandidates.length > 0 && (
                        <div className="rounded-xl border border-border bg-card p-4">
                          <p className="text-sm font-semibold">Fields per variant</p>
                          <p className="mt-1 text-xs text-muted-foreground">
                            Choose which flagged attributes change per combination.
                            Unselected attributes are saved once on the product and stay
                            identical across variants.
                          </p>
                          <div className="mt-2 flex flex-wrap gap-2">
                            {variantAttributeCandidates.map(({ field }) => {
                              const code = normalizeCode(field.code);
                              const active = perVariantFieldCodes.includes(code);
                              return (
                                <button
                                  key={code}
                                  type="button"
                                  onClick={() =>
                                    handleTogglePerVariantField(code, !active)
                                  }
                                  className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                                    active
                                      ? "border-primary bg-primary/10 text-primary"
                                      : "border-border bg-background text-muted-foreground hover:border-primary/50"
                                  }`}
                                >
                                  {active ? "✓ " : ""}
                                  {field.name ?? code}
                                </button>
                              );
                            })}
                          </div>
                          {variantThemes.length > 0 && (
                            <p className="mt-2 text-[11px] text-muted-foreground">
                              Variant axes are always per variant:{" "}
                              {variantThemes.map((attr) => attr.name ?? attr.code).join(", ")}.
                            </p>
                          )}
                        </div>
                      )}
                      <VariantsManager
                        productId={productId}
                        product={productData}
                        attributes={variantThemes}
                        variantFields={variantFields}
                        sellerMode={isSellerCatalogMode}
                        onUpdate={handleChange}
                      />
                    </div>
                  )
                ) : (
                  <div className="space-y-4">
                    {visibleGroups.map((group) => (
                      <GroupRenderer
                        key={group.id}
                        group={group}
                        productId={productId}
                        productData={productData}
                        validationErrors={validationErrors}
                        handleChange={handleChange}
                        units={units}
                        sellerMode={sellerMode}
                        readOnly={isSellerExistingProduct}
                      />
                    ))}
                    {isSellerExistingProduct && visibleGroups.length === 0 && (
                      <div className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">
                        This category step has no shared fields to review. Seller offer fields are available in the Your offer step.
                      </div>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Sticky action bar — always pinned to the bottom */}
        <div className="sticky bottom-0 z-20 mt-auto flex items-center justify-between gap-2 border-t border-border/60 bg-muted/80 px-3 py-3 sm:px-4 backdrop-blur-sm dark:bg-card/80">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCancelClick}
              disabled={isSubmitting}
              className="rounded-lg bg-background px-3 py-2 text-sm font-medium text-foreground transition hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50 dark:bg-muted"
            >
              Cancel
            </button>
            {currentStep > 0 && (
              <button
                type="button"
                onClick={handlePrev}
                disabled={isSubmitting}
                className="rounded-lg bg-background px-3 py-2 text-sm font-medium text-foreground transition hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50 dark:bg-muted"
              >
                Previous
              </button>
            )}
            <p className="mt-0.5 text-xs text-muted-foreground">
            {renderSteps.length > 0
                ? `Step ${currentStep + 1} of ${renderSteps.length}`
                : "Fill in product details"}
            </p>
          </div>

          {currentStep < renderSteps.length - 1 ? (
            <button
              type="button"
              onClick={handleNext}
              className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition hover:bg-primary/90"
            >
              Continue
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSubmit}
              disabled={isSubmitting || (isSellerExistingProduct && !sellerCanList) || (sellerEditRequestMode && sellerEditRequestStatus === "pending_review")}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isSubmitting && (
                <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-primary-foreground/30 border-t-primary-foreground" />
              )}
              {isSubmitting ? "Saving…" : sellerReviewMode ? "Submit updates for review" : sellerEditRequestMode ? (sellerEditRequestStatus === "changes_requested" ? "Resubmit edit request" : "Submit edit request") : sellerMode ? (isSellerExistingProduct ? "Save offer" : "Create product & offer") : "Save product"}
            </button>
          )}
        </div>
      </form>

      <ConfirmDialog
        isOpen={isCancelDialogOpen}
        onClose={() => setIsCancelDialogOpen(false)}
        onConfirm={handleConfirmCancel}
        title="Discard this draft?"
        message="Your unsaved changes will be lost and the draft will be deleted. This action cannot be undone."
        confirmLabel="Discard & exit"
        cancelLabel="Keep editing"
        danger
      />
    </div>
  );
};

export default ProductForm;
