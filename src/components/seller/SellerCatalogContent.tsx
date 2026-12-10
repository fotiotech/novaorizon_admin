"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import toast from "react-hot-toast";
import api from "@/lib/api";
import {
  createSellerListing,
  createSellerCatalogProduct,
  getSellerBrandRequests,
  getSellerCatalogSchema,
  getSellerListings,
  lookupSellerBarcode,
  requestSellerBrand,
  updateSellerListing,
} from "@/lib/api/seller";

const inputClass = "w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary";
const coreFormCodes = new Set(["name", "categoryId", "brand", "productCode", "normalizedBarcode", "price", "quantity", "variants"]);

function isCoreFormField(field: any) {
  return coreFormCodes.has(String(field.formCode ?? field.code));
}

function isProductCodeField(field: any) {
  return String(field.groupCode).toLowerCase() === "productcode";
}

function isVariantRowField(field: any) {
  const groupCode = String(field.groupCode).toLowerCase();
  return field.isVariant === true || field.isVariantAttribute === true || groupCode === "variantthemes" || isProductCodeField(field);
}

function flattenCategories(rows: any[]) {
  const byParent = new Map<string, any[]>();
  for (const row of rows) {
    const key = String(row.parentId ?? "");
    byParent.set(key, [...(byParent.get(key) ?? []), row]);
  }
  const result: Array<{ id: string; label: string }> = [];
  const walk = (parentId: string, depth: number) => {
    for (const row of byParent.get(parentId) ?? []) {
      result.push({ id: String(row._id), label: `${"— ".repeat(depth)}${row.name}` });
      walk(String(row._id), depth + 1);
    }
  };
  walk("", 0);
  return result;
}

function variantLabel(variant: any) {
  return Object.entries(variant ?? {})
    .filter(([key, value]) => !["_id", "variantId", "sku", "price", "quantity", "reserved", "images", "mainImage", "productCode", "normalizedBarcode", "lowStockThreshold"].includes(key) && value != null && value !== "")
    .map(([, value]) => String(value))
    .join(" / ") || variant?.sku || variant?.variantId || "Variant";
}

function flattenPropertyFields(sets: any[]): any[] {
  const fields: any[] = [];
  const walk = (groups: any[]) => {
    for (const group of groups ?? []) {
      fields.push(...(group.attributes ?? []).map((field: any) => ({ ...field, groupCode: group.code, formCode: field.code.replace(/_([a-z])/g, (_match: string, letter: string) => letter.toUpperCase()) })));
      walk(group.children ?? []);
    }
  };
  for (const set of sets ?? []) walk(set.groups);
  return fields;
}

function SellerAttributeInput({
  field,
  value,
  onChange,
}: {
  field: any;
  value: any;
  onChange: (value: any) => void;
}) {
  const key = String(field.formCode ?? field.code);
  const label = field.name || field.code;
  if (field.type === "boolean" || field.type === "checkbox") {
    return (
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={Boolean(value)} onChange={(event) => onChange(event.target.checked)} />
        {label}{field.isRequired ? " *" : ""}
      </label>
    );
  }
  if (field.type === "select" && Array.isArray(field.options) && field.options.length > 0) {
    return (
      <label className="block space-y-1">
        <span className="text-xs font-medium text-muted-foreground">{label}{field.isRequired ? " *" : ""}</span>
        <select className={inputClass} required={Boolean(field.isRequired)} value={value ?? ""} onChange={(event) => onChange(event.target.value)}>
          <option value="">Choose…</option>
          {field.options.map((option: string) => <option key={option} value={option}>{option}</option>)}
        </select>
      </label>
    );
  }
  const multiline = ["textarea", "longtext", "richtext"].includes(String(field.type).toLowerCase());
  return (
    <label className="block space-y-1">
      <span className="text-xs font-medium text-muted-foreground">{label}{field.isRequired ? " *" : ""}</span>
      {multiline ? (
        <textarea className={inputClass} rows={2} required={Boolean(field.isRequired)} value={value ?? ""} onChange={(event) => onChange(event.target.value)} />
      ) : (
        <input className={inputClass} type={field.type === "number" ? "number" : "text"} required={Boolean(field.isRequired)} value={value ?? ""} onChange={(event) => onChange(field.type === "number" && event.target.value !== "" ? Number(event.target.value) : event.target.value)} />
      )}
    </label>
  );
}

function newVariantRow(): any {
  return {
    variantId: typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `variant-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    attributes: {},
    price: "",
    quantity: "",
    sellerSku: "",
    offerAttributes: {},
  };
}

export default function SellerCatalogPage() {
  const [loading, setLoading] = useState(true);
  const [listings, setListings] = useState<any[]>([]);
  const [brands, setBrands] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [brandRequests, setBrandRequests] = useState<any[]>([]);
  const [barcode, setBarcode] = useState("");
  const [barcodeType, setBarcodeType] = useState("EAN");
  const [lookup, setLookup] = useState<any>(null);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [price, setPrice] = useState("");
  const [quantity, setQuantity] = useState("");
  const [sellerSku, setSellerSku] = useState("");
  const [variantValues, setVariantValues] = useState<Record<string, { price: string; quantity: string; sku: string; attributes?: Record<string, any> }>>({});
  const [categoryFields, setCategoryFields] = useState<any[]>([]);
  const [offerValues, setOfferValues] = useState<Record<string, any>>({});
  const [productAttributes, setProductAttributes] = useState<Record<string, any>>({});
  const [hasVariants, setHasVariants] = useState(false);
  const [requestVariants, setRequestVariants] = useState<any[]>([newVariantRow()]);
  const [productDraft, setProductDraft] = useState({ name: "", brandId: "", categoryId: "", description: "" });
  const [brandDraft, setBrandDraft] = useState({ brandName: "", website: "", evidenceUrl: "", message: "" });

  const reload = useCallback(async () => {
    const [nextListings, nextBrands, nextCategories, nextBrandRequests] = await Promise.all([
      getSellerListings(),
      api.get("/catalog/brands").then((res) => res.data?.data ?? []),
      api.get("/catalog/categories/tree").then((res) => res.data?.data ?? []),
      getSellerBrandRequests(),
    ]);
    setListings(nextListings);
    setBrands(nextBrands.filter((brand: any) => brand.status === "active"));
    setCategories(nextCategories);
    setBrandRequests(nextBrandRequests);
  }, []);

  useEffect(() => {
    reload().catch(() => toast.error("Could not load the seller catalog."))
      .finally(() => setLoading(false));
  }, [reload]);

  const categoryOptions = useMemo(() => flattenCategories(categories), [categories]);
  const offerFields = useMemo(() => categoryFields.filter((field) => field.isOffer === true && !isCoreFormField(field)), [categoryFields]);
  const requestMasterFields = useMemo(
    () => categoryFields.filter((field) => !isCoreFormField(field) && !isProductCodeField(field) && field.isOffer !== true && (!hasVariants || !isVariantRowField(field))),
    [categoryFields, hasVariants],
  );
  const requestVariantFields = useMemo(
    () => hasVariants ? categoryFields.filter((field) => !isCoreFormField(field) && field.isOffer !== true && isVariantRowField(field)) : [],
    [categoryFields, hasVariants],
  );
  const requestRootOfferFields = useMemo(
    () => offerFields.filter((field) => !hasVariants || field.isVariantAttribute !== true),
    [offerFields, hasVariants],
  );
  const requestVariantOfferFields = useMemo(
    () => hasVariants ? offerFields.filter((field) => field.isVariantAttribute === true) : [],
    [offerFields, hasVariants],
  );
  const schemaCategoryId = lookup?.found
    ? String(typeof lookup.product?.categoryId === "object" ? lookup.product.categoryId?._id : lookup.product?.categoryId ?? "")
    : productDraft.categoryId;

  useEffect(() => {
    if (!schemaCategoryId) {
      setCategoryFields([]);
      return;
    }
    getSellerCatalogSchema(schemaCategoryId)
      .then((sets) => setCategoryFields(flattenPropertyFields(sets)))
      .catch(() => setCategoryFields([]));
  }, [schemaCategoryId]);

  const searchBarcode = async (event: FormEvent) => {
    event.preventDefault();
    if (!barcode.trim()) return;
    setLookupLoading(true);
    setLookup(null);
    try {
      const result = await lookupSellerBarcode(barcode, barcodeType);
      setLookup(result);
      setHasVariants(result.product?.hasVariants === true);
      setOfferValues(result.listing?.attributes ?? {});
      setPrice(result.listing?.price == null ? "" : String(result.listing.price));
      setQuantity(result.listing?.quantity == null ? "" : String(result.listing.quantity));
      setSellerSku(result.listing?.sellerSku ?? "");
      const savedByVariant = new Map((result.listing?.variants ?? []).map((entry: any) => [String(entry.variantId), entry]));
      setVariantValues(Object.fromEntries((result.product?.variants ?? []).map((variant: any) => {
        const id = String(variant.variantId ?? variant._id ?? variant.sku ?? "");
        const saved: any = savedByVariant.get(id);
        return [id, {
          price: saved?.price == null ? "" : String(saved.price),
          quantity: saved?.quantity == null ? "" : String(saved.quantity),
          sku: saved?.sku ?? "",
          attributes: saved?.attributes ?? {},
        }];
      })));
      if (!result.found) {
        setProductDraft({ name: "", brandId: "", categoryId: "", description: "" });
        setProductAttributes({ type: barcodeType, value: barcode });
        setOfferValues({});
        setVariantValues({});
        setHasVariants(false);
        setRequestVariants([newVariantRow()]);
      }
    } catch (error: any) {
      toast.error(error?.response?.data?.error || "Barcode lookup failed.");
    } finally {
      setLookupLoading(false);
    }
  };

  const submitListing = async (event: FormEvent) => {
    event.preventDefault();
    if (!lookup?.product?._id) return;
    setSaving(true);
    try {
      const product = lookup.product;
      const variants = product.hasVariants
        ? Object.entries(variantValues)
            .filter(([, values]) => values.price !== "" || values.quantity !== "")
            .map(([variantId, values]: [string, any]) => ({ variantId, price: Number(values.price), quantity: Number(values.quantity), sku: values.sku, attributes: values.attributes ?? {} }))
        : undefined;
      await createSellerListing({
        productId: String(product._id),
        price: Number(price),
        quantity: Number(quantity),
        sellerSku,
        attributes: offerValues,
        variants,
      });
      toast.success(lookup.alreadyListed ? "Your offer was updated." : "Your product offer is live.");
      setLookup({ ...lookup, alreadyListed: true, listing: true });
      await reload();
    } catch (error: any) {
      toast.error(error?.response?.data?.error || "Could not create the listing.");
    } finally {
      setSaving(false);
    }
  };

  const createProduct = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      const rootProductCode = !hasVariants && productAttributes.type && productAttributes.value
        ? { type: productAttributes.type, value: productAttributes.value }
        : !hasVariants && barcode.trim()
          ? { type: barcodeType, value: barcode }
          : undefined;
      const masterVariantRows = hasVariants
        ? requestVariants.map((variant: any) => {
            const code = variant.attributes?.type && variant.attributes?.value
              ? { type: variant.attributes.type, value: variant.attributes.value }
              : variant.variantId === requestVariants[0]?.variantId && barcode.trim()
                ? { type: barcodeType, value: barcode }
                : undefined;
            return {
              variantId: variant.variantId,
              attributes: variant.attributes,
              productCode: code,
              price: Number(variant.price),
              quantity: Number(variant.quantity),
              sellerSku: variant.sellerSku,
              offerAttributes: variant.offerAttributes,
            };
          })
        : undefined;
      await createSellerCatalogProduct({
        productCode: rootProductCode,
        ...productDraft,
        images: [],
        hasVariants,
        productAttributes,
        variants: masterVariantRows,
        offerAttributes: offerValues,
        price: !hasVariants ? Number(price) : undefined,
        quantity: !hasVariants ? Number(quantity) : undefined,
        sellerSku: !hasVariants ? sellerSku : undefined,
      });
      toast.success("Catalog product created and your offer is live.");
      setLookup(null);
      setBarcode("");
      setHasVariants(false);
      setProductAttributes({});
      setOfferValues({});
      setRequestVariants([newVariantRow()]);
      await reload();
    } catch (error: any) {
      const matched = error?.response?.data?.data;
      if (matched?.product) {
        const product = matched.product;
        const listing = matched.listing;
        setLookup({
          found: true,
          product,
          listing,
          alreadyListed: Boolean(matched.alreadyListed),
          canList: matched.canList ?? product.status === "active",
          matchedVariantId: null,
        });
        setHasVariants(product.hasVariants === true);
        setBarcode(product.productCode?.value || product.normalizedBarcode || barcode);
        setOfferValues(listing?.attributes ?? {});
        setPrice(listing?.price == null ? "" : String(listing.price));
        setQuantity(listing?.quantity == null ? "" : String(listing.quantity));
        setSellerSku(listing?.sellerSku ?? "");
        const savedByVariant = new Map((listing?.variants ?? []).map((entry: any) => [String(entry.variantId), entry]));
        setVariantValues(Object.fromEntries((product.variants ?? []).map((variant: any) => {
          const id = String(variant.variantId ?? variant._id ?? variant.sku ?? "");
          const saved: any = savedByVariant.get(id);
          return [id, {
            price: saved?.price == null ? "" : String(saved.price),
            quantity: saved?.quantity == null ? "" : String(saved.quantity),
            sku: saved?.sku ?? "",
            attributes: saved?.attributes ?? {},
          }];
        })));
        toast.success("A matching catalog product was found. You can add or update your offer below.");
      } else {
        toast.error(error?.response?.data?.error || "Could not create the catalog product.");
      }
    } finally {
      setSaving(false);
    }
  };

  const submitBrandRequest = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      const result = await requestSellerBrand(brandDraft);
      toast.success(result?.alreadyExists
        ? `“${result.brand?.name || brandDraft.brandName}” is already approved. Select it when you list a product.`
        : "Brand request sent for review.");
      setBrandDraft({ brandName: "", website: "", evidenceUrl: "", message: "" });
      await reload();
    } catch (error: any) {
      toast.error(error?.response?.data?.error || "Could not submit the brand request.");
    } finally {
      setSaving(false);
    }
  };

  const toggleListing = async (listing: any) => {
    try {
      await updateSellerListing(String(listing._id), { isActive: !listing.isActive });
      await reload();
    } catch (error: any) {
      toast.error(error?.response?.data?.error || "Could not update the listing.");
    }
  };

  const editListing = (listing: any) => {
    const product = listing.productId;
    if (!product?._id) return;
    const savedByVariant = new Map((listing.variants ?? []).map((entry: any) => [String(entry.variantId), entry]));
    setLookup({ found: true, canList: product.status === "active", alreadyListed: true, listing, product });
    setHasVariants(product.hasVariants === true);
    setBarcode(product.productCode?.value || product.normalizedBarcode || "");
    setPrice(listing.price == null ? "" : String(listing.price));
    setQuantity(listing.quantity == null ? "" : String(listing.quantity));
    setSellerSku(listing.sellerSku ?? "");
    setOfferValues(listing.attributes ?? {});
    setVariantValues(Object.fromEntries((product.variants ?? []).map((variant: any) => {
      const id = String(variant.variantId ?? variant._id ?? variant.sku ?? "");
      const saved: any = savedByVariant.get(id);
      return [id, {
        price: saved?.price == null ? "" : String(saved.price),
        quantity: saved?.quantity == null ? "" : String(saved.quantity),
        sku: saved?.sku ?? "",
        attributes: saved?.attributes ?? {},
      }];
    })));
    document.querySelector("section")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const toggleRequestVariants = (enabled: boolean) => {
    if (enabled) {
      const first = newVariantRow();
      const fieldsToMove = categoryFields.filter((field) =>
        !isCoreFormField(field) && field.isOffer !== true && isVariantRowField(field),
      );
      const offerFieldsToMove = offerFields.filter((field) => field.isVariantAttribute === true);
      for (const field of fieldsToMove) {
        const key = String(field.formCode ?? field.code);
        if (productAttributes[key] !== undefined) first.attributes[key] = productAttributes[key];
      }
      for (const field of offerFieldsToMove) {
        const key = String(field.formCode ?? field.code);
        if (offerValues[key] !== undefined) first.offerAttributes[key] = offerValues[key];
      }
      if (barcode.trim()) {
        first.attributes.type = barcodeType;
        first.attributes.value = barcode;
      }
      setRequestVariants([first]);
      setHasVariants(true);
      return;
    }
    const first = requestVariants[0];
    if (first) {
      setProductAttributes((previous) => ({ ...previous, ...(first.attributes ?? {}) }));
      setOfferValues((previous) => ({ ...previous, ...(first.offerAttributes ?? {}) }));
      if (first.price !== "") setPrice(String(first.price));
      if (first.quantity !== "") setQuantity(String(first.quantity));
      if (first.sellerSku) setSellerSku(first.sellerSku);
    }
    setHasVariants(false);
  };

  const updateRequestVariant = (variantId: string, update: (current: any) => any) => {
    setRequestVariants((previous) => previous.map((variant) =>
      variant.variantId === variantId ? update(variant) : variant,
    ));
  };

  if (loading) return <p className="py-20 text-center text-sm text-muted-foreground">Loading catalog…</p>;

  return (
    <div className="space-y-7">
      <header>
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">Catalog</p>
        <h1 className="mt-2 text-2xl font-semibold sm:text-3xl">Products & your offers</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">Search by barcode to add an offer to a shared Novaorizon product. If no product matches, create it and publish your offer immediately. Seller prices, stock, and offer fields stay separate.</p>
      </header>

      <section className="rounded-2xl border border-border bg-card p-5">
        <h2 className="font-semibold">Find a product by barcode</h2>
        <form onSubmit={searchBarcode} className="mt-4 grid gap-3 sm:grid-cols-[150px_1fr_auto]">
          <select className={inputClass} value={barcodeType} onChange={(e) => setBarcodeType(e.target.value)}>
            <option value="EAN">EAN-13</option><option value="UPC">UPC-A</option><option value="ISBN">ISBN-13</option>
          </select>
          <input className={inputClass} value={barcode} onChange={(e) => setBarcode(e.target.value)} placeholder="Scan or enter barcode" />
          <button disabled={lookupLoading || !barcode.trim()} className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50">{lookupLoading ? "Searching…" : "Search"}</button>
        </form>

        {lookup && (
          <form
            onSubmit={lookup.found ? submitListing : createProduct}
            className="mt-5 space-y-4 rounded-xl border border-border p-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="font-semibold">Product & store offer</h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  Shared product details and your store&apos;s listing are managed together here.
                </p>
              </div>
              {lookup.found && (
                <span className="rounded-full bg-muted px-3 py-1 text-xs">
                  Existing catalog product
                </span>
              )}
            </div>

            {lookup.found ? (
              lookup.canList ? (
                <>
                  {lookup.alreadyListed && (
                    <p className="text-sm text-muted-foreground">
                      Update your store&apos;s price, stock, and offer attributes below.
                    </p>
                  )}
                  <div className="rounded-lg bg-muted/30 p-4">
                    <h4 className="text-sm font-semibold">Shared catalog product</h4>
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      <div>
                        <p className="text-xs text-muted-foreground">Product name</p>
                        <p className="mt-1 text-sm font-medium">{lookup.product.name}</p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">Brand</p>
                        <p className="mt-1 text-sm font-medium">
                          {lookup.product.brand?.name ?? lookup.product.brandName ?? "—"}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">Category</p>
                        <p className="mt-1 text-sm font-medium">
                          {lookup.product.categoryId?.name ?? lookup.product.categoryName ?? "—"}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">Product code</p>
                        <p className="mt-1 text-sm font-medium">
                          {lookup.product.matchedVariant?.productCode?.value ??
                            lookup.product.productCode?.value ??
                            barcode}
                        </p>
                      </div>
                    </div>
                    {requestMasterFields.some((field) => {
                      const value = lookup.product?.[field.formCode] ??
                        lookup.product?.attributes?.[field.formCode];
                      return value !== undefined && value !== null && value !== "";
                    }) && (
                      <dl className="mt-4 grid gap-3 border-t border-border pt-3 sm:grid-cols-2">
                        {requestMasterFields.map((field) => {
                          const value = lookup.product?.[field.formCode] ??
                            lookup.product?.attributes?.[field.formCode];
                          if (value === undefined || value === null || value === "") return null;
                          return (
                            <div key={field.id}>
                              <dt className="text-xs text-muted-foreground">{field.name ?? field.code}</dt>
                              <dd className="mt-1 text-sm font-medium">
                                {typeof value === "boolean" ? (value ? "Yes" : "No") : String(value)}
                              </dd>
                            </div>
                          );
                        })}
                      </dl>
                    )}
                    {hasVariants && lookup.product.variants?.length > 0 && (
                      <div className="mt-4 border-t border-border pt-3">
                        <p className="text-xs font-medium text-muted-foreground">Master variants</p>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {lookup.product.variants.map((variant: any) => (
                            <span
                              key={String(variant.variantId ?? variant._id ?? variant.sku)}
                              className="rounded-full bg-background px-3 py-1 text-xs"
                            >
                              {variantLabel(variant)}
                              {variant.productCode?.value ? ` · ${variant.productCode.value}` : ""}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <p className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">
                  This catalog item is under review or inactive, so it cannot be listed yet.
                </p>
              )
            ) : (
              <>
                <div>
                  <h4 className="font-semibold">New shared catalog product</h4>
                  <p className="mt-1 text-sm text-muted-foreground">
                    If barcode or product identifiers match an existing item, we will attach your store offer to that product.
                  </p>
                </div>
                <input
                  className={inputClass}
                  required
                  placeholder="Product name"
                  value={productDraft.name}
                  onChange={(e) => setProductDraft({ ...productDraft, name: e.target.value })}
                />
                <div className="grid gap-3 sm:grid-cols-2">
                  <select
                    className={inputClass}
                    required
                    value={productDraft.brandId}
                    onChange={(e) => setProductDraft({ ...productDraft, brandId: e.target.value })}
                  >
                    <option value="">Approved brand</option>
                    {brands.map((brand) => <option key={brand._id} value={brand._id}>{brand.name}</option>)}
                  </select>
                  <select
                    className={inputClass}
                    required
                    value={productDraft.categoryId}
                    onChange={(e) => setProductDraft({ ...productDraft, categoryId: e.target.value })}
                  >
                    <option value="">Category</option>
                    {categoryOptions.map((category) => <option key={category.id} value={category.id}>{category.label}</option>)}
                  </select>
                </div>
                <textarea
                  className={inputClass}
                  rows={3}
                  placeholder="Product description (optional)"
                  value={productDraft.description}
                  onChange={(e) => setProductDraft({ ...productDraft, description: e.target.value })}
                />
                <label className="flex items-center gap-2 rounded-lg bg-muted/30 px-3 py-2 text-sm">
                  <input
                    type="checkbox"
                    checked={hasVariants}
                    onChange={(event) => toggleRequestVariants(event.target.checked)}
                  />
                  This product has variants
                </label>
                {requestMasterFields.length > 0 && (
                  <div className="grid gap-3 rounded-lg border border-border p-3 sm:grid-cols-2">
                    {requestMasterFields.map((field) => (
                      <SellerAttributeInput
                        key={field.id}
                        field={field}
                        value={productAttributes[field.formCode]}
                        onChange={(value) => setProductAttributes((previous) => ({ ...previous, [field.formCode]: value }))}
                      />
                    ))}
                  </div>
                )}
              </>
            )}

            {(!lookup.found || lookup.canList) && (
              <>
                {hasVariants ? (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <h4 className="text-sm font-semibold">
                          {lookup.found ? "Store offers by master variant" : "Master variants & store offers"}
                        </h4>
                        {lookup.found && (
                          <p className="mt-1 text-xs text-muted-foreground">
                            Variant attributes are shared catalog data; price, stock, SKU, and offer attributes belong to your store.
                          </p>
                        )}
                      </div>
                      {!lookup.found && (
                        <button
                          type="button"
                          onClick={() => setRequestVariants((previous) => [...previous, newVariantRow()])}
                          className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium hover:bg-muted"
                        >
                          Add variant
                        </button>
                      )}
                    </div>
                    {lookup.found
                      ? (lookup.product.variants ?? []).map((variant: any) => {
                          const variantId = String(variant.variantId ?? variant._id ?? variant.sku ?? "");
                          const values = variantValues[variantId] ?? { price: "", quantity: "", sku: "", attributes: {} };
                          return (
                            <div key={variantId} className="space-y-3 rounded-lg border border-border p-3">
                              <div className="flex items-center gap-2">
                                <span className="grid h-7 w-7 place-items-center rounded-full bg-muted text-xs font-semibold">
                                  {variantLabel(variant).slice(0, 1).toUpperCase()}
                                </span>
                                <div>
                                  <p className="text-sm font-medium">{variantLabel(variant)}</p>
                                  {variant.productCode?.value && (
                                    <p className="text-xs text-muted-foreground">Code {variant.productCode.value}</p>
                                  )}
                                </div>
                              </div>
                              <div className="grid gap-3 sm:grid-cols-3">
                                <input className={inputClass} type="number" min="1" required placeholder="Your price (CFA)" value={values.price} onChange={(event) => setVariantValues((previous) => ({ ...previous, [variantId]: { ...values, price: event.target.value } }))} />
                                <input className={inputClass} type="number" min="0" required placeholder="Stock quantity" value={values.quantity} onChange={(event) => setVariantValues((previous) => ({ ...previous, [variantId]: { ...values, quantity: event.target.value } }))} />
                                <input className={inputClass} placeholder="Store SKU (optional)" value={values.sku} onChange={(event) => setVariantValues((previous) => ({ ...previous, [variantId]: { ...values, sku: event.target.value } }))} />
                              </div>
                              {requestVariantOfferFields.length > 0 && (
                                <div className="grid gap-3 sm:grid-cols-2">
                                  {requestVariantOfferFields.map((field) => (
                                    <SellerAttributeInput
                                      key={field.id}
                                      field={field}
                                      value={values.attributes?.[field.formCode]}
                                      onChange={(value) => setVariantValues((previous) => ({
                                        ...previous,
                                        [variantId]: {
                                          ...values,
                                          attributes: { ...(values.attributes ?? {}), [field.formCode]: value },
                                        },
                                      }))}
                                    />
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })
                      : requestVariants.map((variant) => (
                          <div key={variant.variantId} className="space-y-3 rounded-lg border border-border p-3">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-semibold text-muted-foreground">Variant {requestVariants.indexOf(variant) + 1}</span>
                              {requestVariants.length > 1 && (
                                <button type="button" onClick={() => setRequestVariants((previous) => previous.filter((row) => row.variantId !== variant.variantId))} className="text-xs text-destructive">Remove</button>
                              )}
                            </div>
                            {requestVariantFields.length > 0 && (
                              <div className="grid gap-3 sm:grid-cols-2">
                                {requestVariantFields.map((field) => (
                                  <SellerAttributeInput
                                    key={field.id}
                                    field={field}
                                    value={variant.attributes[field.formCode]}
                                    onChange={(value) => updateRequestVariant(variant.variantId, (current) => ({ ...current, attributes: { ...current.attributes, [field.formCode]: value } }))}
                                  />
                                ))}
                              </div>
                            )}
                            <div className="grid gap-3 sm:grid-cols-3">
                              <input className={inputClass} type="number" min="1" required placeholder="Your price (CFA)" value={variant.price} onChange={(event) => updateRequestVariant(variant.variantId, (current) => ({ ...current, price: event.target.value }))} />
                              <input className={inputClass} type="number" min="0" required placeholder="Stock quantity" value={variant.quantity} onChange={(event) => updateRequestVariant(variant.variantId, (current) => ({ ...current, quantity: event.target.value }))} />
                              <input className={inputClass} placeholder="Store SKU (optional)" value={variant.sellerSku} onChange={(event) => updateRequestVariant(variant.variantId, (current) => ({ ...current, sellerSku: event.target.value }))} />
                            </div>
                            {requestVariantOfferFields.length > 0 && (
                              <div className="grid gap-3 sm:grid-cols-2">
                                {requestVariantOfferFields.map((field) => (
                                  <SellerAttributeInput
                                    key={field.id}
                                    field={field}
                                    value={variant.offerAttributes[field.formCode]}
                                    onChange={(value) => updateRequestVariant(variant.variantId, (current) => ({ ...current, offerAttributes: { ...current.offerAttributes, [field.formCode]: value } }))}
                                  />
                                ))}
                              </div>
                            )}
                          </div>
                        ))}
                  </div>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-3">
                    <input className={inputClass} type="number" min="1" required placeholder="Your price (CFA)" value={price} onChange={(event) => setPrice(event.target.value)} />
                    <input className={inputClass} type="number" min="0" required placeholder="Stock quantity" value={quantity} onChange={(event) => setQuantity(event.target.value)} />
                    <input className={inputClass} placeholder="Store SKU (optional)" value={sellerSku} onChange={(event) => setSellerSku(event.target.value)} />
                  </div>
                )}

                {requestRootOfferFields.length > 0 && (
                  <div className="grid gap-3 rounded-lg border border-border p-3 sm:grid-cols-2">
                    {requestRootOfferFields.map((field) => (
                      <SellerAttributeInput
                        key={field.id}
                        field={field}
                        value={offerValues[field.formCode]}
                        onChange={(value) => setOfferValues((previous) => ({ ...previous, [field.formCode]: value }))}
                      />
                    ))}
                  </div>
                )}

                <button
                  disabled={saving || (!lookup.found && (brands.length === 0 || categoryOptions.length === 0))}
                  className="rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50"
                >
                  {saving
                    ? "Saving…"
                    : lookup.found
                      ? lookup.alreadyListed ? "Save product form" : "List this product"
                      : "Create product and publish offer"}
                </button>
              </>
            )}
          </form>
        )}
      </section>

      <section className="rounded-2xl border border-border bg-card p-5">
        <h2 className="font-semibold">Your listings <span className="text-sm font-normal text-muted-foreground">({listings.length})</span></h2>
        {listings.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">No listings yet.</p> : <div className="mt-4 divide-y divide-border">
          {listings.map((listing: any) => <div key={listing._id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div><p className="font-medium">{listing.productId?.name ?? "Catalog product"}</p><p className="mt-1 text-xs text-muted-foreground">{listing.variants?.length ? `${listing.variants.length} variant offer(s)` : `${listing.price} CFA · ${Math.max(0, listing.quantity - listing.reserved)} available`}</p></div>
            <div className="flex gap-2">
              <button onClick={() => editListing(listing)} className="rounded-lg border border-border px-3 py-2 text-xs font-medium hover:bg-muted">Edit product & offer</button>
              <button onClick={() => void toggleListing(listing)} className="rounded-lg border border-border px-3 py-2 text-xs font-medium hover:bg-muted">{listing.isActive ? "Pause listing" : "Resume listing"}</button>
            </div>
          </div>)}
        </div>}
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-2xl border border-border bg-card p-5">
          <h2 className="font-semibold">Request a brand</h2>
          <form onSubmit={submitBrandRequest} className="mt-4 space-y-3">
            <input className={inputClass} required placeholder="Brand name" value={brandDraft.brandName} onChange={(e) => setBrandDraft({ ...brandDraft, brandName: e.target.value })} />
            <input className={inputClass} type="url" placeholder="Brand website" value={brandDraft.website} onChange={(e) => setBrandDraft({ ...brandDraft, website: e.target.value })} />
            <input className={inputClass} type="url" placeholder="Evidence URL (optional)" value={brandDraft.evidenceUrl} onChange={(e) => setBrandDraft({ ...brandDraft, evidenceUrl: e.target.value })} />
            <textarea className={inputClass} rows={2} placeholder="Additional information (optional)" value={brandDraft.message} onChange={(e) => setBrandDraft({ ...brandDraft, message: e.target.value })} />
            <button disabled={saving} className="rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground">Send brand request</button>
          </form>
          <ul className="mt-4 space-y-2 text-sm">{brandRequests.map((request: any) => <li key={request._id} className="flex justify-between gap-3 rounded-lg bg-muted/30 px-3 py-2"><span>{request.brandName}</span><span className="text-muted-foreground">{request.status}</span></li>)}</ul>
        </section>

      </div>
    </div>
  );
}
