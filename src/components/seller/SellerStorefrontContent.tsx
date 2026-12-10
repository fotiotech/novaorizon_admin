"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import toast from "react-hot-toast";
import {
  createSellerCollection,
  createSellerPromotion,
  deactivateSellerPromotion,
  deleteSellerCollection,
  getSellerStorefront,
} from "@/lib/api/seller";

const inputClass = "w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-primary";
const dateValue = (offsetDays: number) => {
  const date = new Date(Date.now() + offsetDays * 86400000);
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
};

export default function SellerStorefrontContent() {
  const [data, setData] = useState<any>({ products: [], collections: [], promotions: [] });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [collection, setCollection] = useState({ name: "", description: "", productIds: [] as string[] });
  const [promotion, setPromotion] = useState({
    name: "", description: "", calculationType: "percentage", value: "10", code: "",
    productIds: [] as string[], startDate: dateValue(0), endDate: dateValue(7),
  });

  const reload = useCallback(async () => setData(await getSellerStorefront()), []);
  useEffect(() => {
    reload().catch(() => toast.error("Could not load the storefront."))
      .finally(() => setLoading(false));
  }, [reload]);

  const toggleId = (field: "collection" | "promotion", id: string) => {
    if (field === "collection") setCollection((current) => ({
      ...current, productIds: current.productIds.includes(id)
        ? current.productIds.filter((item) => item !== id) : [...current.productIds, id],
    }));
    else setPromotion((current) => ({
      ...current, productIds: current.productIds.includes(id)
        ? current.productIds.filter((item) => item !== id) : [...current.productIds, id],
    }));
  };

  const submitCollection = async (event: FormEvent) => {
    event.preventDefault(); setSaving(true);
    try {
      await createSellerCollection(collection);
      setCollection({ name: "", description: "", productIds: [] });
      await reload(); toast.success("Collection added to your store.");
    } catch (error: any) { toast.error(error?.response?.data?.error || "Could not save collection."); }
    finally { setSaving(false); }
  };

  const submitPromotion = async (event: FormEvent) => {
    event.preventDefault(); setSaving(true);
    try {
      await createSellerPromotion({
        ...promotion,
        value: Number(promotion.value),
        startDate: new Date(promotion.startDate).toISOString(),
        endDate: new Date(promotion.endDate).toISOString(),
      });
      setPromotion((current) => ({ ...current, name: "", description: "", value: "10", code: "", productIds: [] }));
      await reload(); toast.success("Promotion added to your store.");
    } catch (error: any) { toast.error(error?.response?.data?.error || "Could not save promotion."); }
    finally { setSaving(false); }
  };

  if (loading) return <p className="py-20 text-center text-sm text-muted-foreground">Loading storefront…</p>;
  const productPicker = (field: "collection" | "promotion", selected: string[]) => (
    <div className="max-h-56 space-y-1 overflow-y-auto rounded-xl border border-border p-2">
      {data.products.length === 0 ? <p className="p-3 text-sm text-muted-foreground">List a product to add it here.</p> : data.products.map((product: any) => (
        <label key={product._id} className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2 text-sm hover:bg-muted/60">
          <input type="checkbox" checked={selected.includes(product._id)} onChange={() => toggleId(field, product._id)} className="accent-primary" />
          <span className="min-w-0 flex-1 truncate">{product.name}</span>
          <span className="text-xs text-muted-foreground">{Number(product.price).toLocaleString()} CFA</span>
        </label>
      ))}
    </div>
  );

  return <main className="mx-auto max-w-6xl space-y-8 p-4 sm:p-6">
    <header><p className="text-xs font-semibold uppercase tracking-[.16em] text-primary">Store experience</p><h1 className="mt-1 text-2xl font-bold">Storefront</h1><p className="mt-2 max-w-2xl text-sm text-muted-foreground">Organize your listed products into collections and create store-only promotions.</p></header>
    <section className="grid gap-6 xl:grid-cols-2">
      <form onSubmit={submitCollection} className="space-y-4 rounded-2xl border border-border bg-card p-5">
        <div><h2 className="font-semibold">New collection</h2><p className="mt-1 text-xs text-muted-foreground">Choose products currently listed by this store.</p></div>
        <input required minLength={2} maxLength={100} className={inputClass} placeholder="Collection name" value={collection.name} onChange={(event) => setCollection({ ...collection, name: event.target.value })} />
        <textarea maxLength={500} rows={2} className={inputClass} placeholder="Short description (optional)" value={collection.description} onChange={(event) => setCollection({ ...collection, description: event.target.value })} />
        {productPicker("collection", collection.productIds)}
        <button disabled={saving || !collection.productIds.length} className="rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50">Create collection</button>
      </form>
      <form onSubmit={submitPromotion} className="space-y-4 rounded-2xl border border-border bg-card p-5">
        <div><h2 className="font-semibold">New promotion</h2><p className="mt-1 text-xs text-muted-foreground">Discount applies only to selected products sold by this store.</p></div>
        <input required minLength={2} maxLength={100} className={inputClass} placeholder="Promotion name" value={promotion.name} onChange={(event) => setPromotion({ ...promotion, name: event.target.value })} />
        <textarea maxLength={500} rows={2} className={inputClass} placeholder="Description (optional)" value={promotion.description} onChange={(event) => setPromotion({ ...promotion, description: event.target.value })} />
        <div className="grid grid-cols-2 gap-3">
          <select className={inputClass} value={promotion.calculationType} onChange={(event) => setPromotion({ ...promotion, calculationType: event.target.value })}><option value="percentage">Percentage off</option><option value="fixed_amount">Amount off (CFA)</option></select>
          <input required type="number" min="1" max={promotion.calculationType === "percentage" ? 100 : undefined} className={inputClass} value={promotion.value} onChange={(event) => setPromotion({ ...promotion, value: event.target.value })} />
        </div>
        <input maxLength={40} className={inputClass} placeholder="Promo code (optional)" value={promotion.code} onChange={(event) => setPromotion({ ...promotion, code: event.target.value.toUpperCase() })} />
        <div className="grid grid-cols-2 gap-3"><label className="text-xs text-muted-foreground">Starts<input required type="datetime-local" className={`${inputClass} mt-1`} value={promotion.startDate} onChange={(event) => setPromotion({ ...promotion, startDate: event.target.value })} /></label><label className="text-xs text-muted-foreground">Ends<input required type="datetime-local" className={`${inputClass} mt-1`} value={promotion.endDate} onChange={(event) => setPromotion({ ...promotion, endDate: event.target.value })} /></label></div>
        {productPicker("promotion", promotion.productIds)}
        <button disabled={saving || !promotion.productIds.length} className="rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50">Create promotion</button>
      </form>
    </section>
    <section className="grid gap-6 xl:grid-cols-2">
      <div className="space-y-3"><h2 className="font-semibold">Your collections</h2>{data.collections.length === 0 ? <p className="rounded-xl border border-dashed border-border p-5 text-sm text-muted-foreground">No collections yet.</p> : data.collections.map((item: any) => <article key={item._id} className="flex items-center justify-between gap-4 rounded-xl border border-border bg-card p-4"><div className="min-w-0"><h3 className="truncate text-sm font-semibold">{item.name}</h3><p className="mt-1 text-xs text-muted-foreground">{item.items?.length ?? 0} products · {item.status}</p></div><button type="button" onClick={async () => { try { await deleteSellerCollection(item._id); await reload(); } catch { toast.error("Could not delete collection."); } }} className="text-xs font-medium text-destructive">Delete</button></article>)}</div>
      <div className="space-y-3"><h2 className="font-semibold">Your promotions</h2>{data.promotions.length === 0 ? <p className="rounded-xl border border-dashed border-border p-5 text-sm text-muted-foreground">No promotions yet.</p> : data.promotions.map((item: any) => <article key={item._id} className="flex items-center justify-between gap-4 rounded-xl border border-border bg-card p-4"><div className="min-w-0"><h3 className="truncate text-sm font-semibold">{item.name}</h3><p className="mt-1 text-xs text-muted-foreground">{item.promotionType?.name}{item.code ? ` · Code ${item.code}` : " · Automatic"} · {new Date(item.endDate).toLocaleDateString()}</p></div><button type="button" onClick={async () => { try { await deactivateSellerPromotion(item._id); await reload(); } catch { toast.error("Could not end promotion."); } }} className="text-xs font-medium text-destructive">End</button></article>)}</div>
    </section>
  </main>;
}
