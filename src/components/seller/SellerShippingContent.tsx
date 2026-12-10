"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { ReactNode } from "react";
import { Add, DeleteOutline, EditOutlined, LocalShipping, Remove } from "@mui/icons-material";
import toast from "react-hot-toast";
import { ConfirmDialog } from "@/components/ux/ConfirmDialog";
import {
  applyAsSeller,
  createSellerCarrier,
  deleteSellerCarrier,
  getMySeller,
  getSellerCarriers,
  updateSellerCarrier,
  type SellerApplicationInput,
} from "@/lib/api/seller";

type ShippingDetails = Pick<
  SellerApplicationInput,
  | "pickupAddress"
  | "deliveryFee"
  | "freeDeliveryThreshold"
  | "deliveryRegions"
  | "estimatedDeliveryDays"
  | "deliveryInstructions"
>;

type CarrierRegion = {
  region: string;
  basePrice: number;
  averageDeliveryTime: string;
};

type StoreCarrier = {
  _id: string;
  name: string;
  contact: string;
  email: string;
  costWeight: number;
  regionsServed: CarrierRegion[];
};

type CarrierDraft = Omit<StoreCarrier, "_id">;

const inputClass = "w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15";
const emptyCarrier: CarrierDraft = {
  name: "",
  contact: "",
  email: "",
  costWeight: 0,
  regionsServed: [{ region: "", basePrice: 0, averageDeliveryTime: "" }],
};

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block space-y-1.5"><span className="text-sm font-medium">{label}</span>{children}</label>;
}

function readError(error: any, fallback: string) {
  const fields = error?.response?.data?.fieldErrors;
  return error?.response?.data?.error || Object.values(fields ?? {}).flat().join(" ") || fallback;
}

export default function SellerShippingContent() {
  const [store, setStore] = useState<any>(null);
  const [shipping, setShipping] = useState<ShippingDetails>({
    pickupAddress: { street: "", city: "", region: "", country: "CM" },
    deliveryFee: 0,
    freeDeliveryThreshold: null,
    deliveryRegions: [],
    estimatedDeliveryDays: 3,
    deliveryInstructions: "",
  });
  const [carriers, setCarriers] = useState<StoreCarrier[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [savingDetails, setSavingDetails] = useState(false);
  const [savingCarrier, setSavingCarrier] = useState(false);
  const [showCarrierForm, setShowCarrierForm] = useState(false);
  const [editingCarrierId, setEditingCarrierId] = useState<string | null>(null);
  const [carrierDraft, setCarrierDraft] = useState<CarrierDraft>(emptyCarrier);
  const [deleteTarget, setDeleteTarget] = useState<StoreCarrier | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([getMySeller(), getSellerCarriers()])
      .then(([seller, rows]) => {
        if (!active || !seller) return;
        setStore(seller);
        setShipping({
          pickupAddress: {
            street: seller.pickupAddress?.street ?? "",
            city: seller.pickupAddress?.city ?? "",
            region: seller.pickupAddress?.region ?? "",
            country: seller.pickupAddress?.country ?? "CM",
          },
          deliveryFee: Number(seller.deliveryFee ?? 0),
          freeDeliveryThreshold: seller.freeDeliveryThreshold == null ? null : Number(seller.freeDeliveryThreshold),
          deliveryRegions: Array.isArray(seller.deliveryRegions) ? seller.deliveryRegions : [],
          estimatedDeliveryDays: Number(seller.estimatedDeliveryDays ?? 3),
          deliveryInstructions: seller.deliveryInstructions ?? "",
        });
        setCarriers(Array.isArray(rows) ? rows : []);
      })
      .catch((error) => {
        const message = readError(error, "Could not load store shipping details.");
        setLoadError(message);
        toast.error(message);
      })
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, []);

  const updateAddress = (key: keyof ShippingDetails["pickupAddress"], value: string) => {
    setShipping((current) => ({
      ...current,
      pickupAddress: { ...current.pickupAddress, [key]: value },
    }));
  };

  const saveShippingDetails = async (event: FormEvent) => {
    event.preventDefault();
    if (!store) return;
    setSavingDetails(true);
    try {
      await applyAsSeller({
        businessName: store.businessName,
        legalName: store.legalName,
        email: store.email,
        phone: store.phone,
        website: store.website ?? "",
        registrationNumber: store.registrationNumber ?? "",
        ...shipping,
      });
      toast.success("Store shipping details saved.");
    } catch (error: any) {
      toast.error(readError(error, "Could not save store shipping details."));
    } finally {
      setSavingDetails(false);
    }
  };

  const resetCarrierForm = () => {
    setShowCarrierForm(false);
    setEditingCarrierId(null);
    setCarrierDraft(emptyCarrier);
  };

  const openNewCarrierForm = () => {
    setEditingCarrierId(null);
    setCarrierDraft(emptyCarrier);
    setShowCarrierForm(true);
  };

  const openEditCarrierForm = (carrier: StoreCarrier) => {
    setEditingCarrierId(carrier._id);
    setCarrierDraft({
      name: carrier.name,
      contact: carrier.contact ?? "",
      email: carrier.email ?? "",
      costWeight: Number(carrier.costWeight ?? 0),
      regionsServed: carrier.regionsServed?.length
        ? carrier.regionsServed.map((region) => ({
            region: region.region,
            basePrice: Number(region.basePrice ?? 0),
            averageDeliveryTime: region.averageDeliveryTime ?? "",
          }))
        : [{ region: "", basePrice: 0, averageDeliveryTime: "" }],
    });
    setShowCarrierForm(true);
  };

  const updateCarrierRegion = (index: number, key: keyof CarrierRegion, value: string) => {
    setCarrierDraft((current) => ({
      ...current,
      regionsServed: current.regionsServed.map((region, row) => row === index
        ? { ...region, [key]: key === "basePrice" ? Number(value) : value }
        : region),
    }));
  };

  const saveCarrier = async (event: FormEvent) => {
    event.preventDefault();
    setSavingCarrier(true);
    const payload = {
      ...carrierDraft,
      costWeight: Number(carrierDraft.costWeight),
      regionsServed: carrierDraft.regionsServed.map((region) => ({
        ...region,
        basePrice: Number(region.basePrice),
      })),
    };
    try {
      if (editingCarrierId) await updateSellerCarrier(editingCarrierId, payload);
      else await createSellerCarrier(payload);
      const rows = await getSellerCarriers();
      setCarriers(Array.isArray(rows) ? rows : []);
      toast.success(editingCarrierId ? "Carrier updated." : "Carrier added to this store.");
      resetCarrierForm();
    } catch (error: any) {
      toast.error(readError(error, "Could not save this carrier."));
    } finally {
      setSavingCarrier(false);
    }
  };

  const removeCarrier = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteSellerCarrier(deleteTarget._id);
      setCarriers((current) => current.filter((carrier) => carrier._id !== deleteTarget._id));
      toast.success("Carrier removed from this store.");
    } catch (error: any) {
      toast.error(readError(error, "Could not delete this carrier."));
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
    }
  };

  if (loading) return <div className="py-20 text-center text-sm text-muted-foreground">Loading store shipping…</div>;
  if (loadError || !store) {
    return <div role="alert" className="mx-auto max-w-3xl rounded-xl border border-destructive/30 bg-destructive/5 p-5 text-sm text-destructive">{loadError || "Select an active store to manage shipping details."}</div>;
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">{store?.businessName ?? "Your store"}</p>
        <h1 className="mt-2 text-2xl font-semibold sm:text-3xl">Shipping details</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">
          Set your pickup and delivery terms, then add the carriers your store works with. Store carriers are available only in this store’s product offers.
        </p>
      </header>

      <form onSubmit={saveShippingDetails} className="space-y-5 rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-7">
        <div>
          <h2 className="text-lg font-semibold">Pickup and delivery</h2>
          <p className="mt-1 text-sm text-muted-foreground">Customers see these terms when ordering from your store.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Pickup address"><input className={inputClass} required maxLength={240} value={shipping.pickupAddress.street} onChange={(event) => updateAddress("street", event.target.value)} /></Field>
          <Field label="City"><input className={inputClass} required value={shipping.pickupAddress.city} onChange={(event) => updateAddress("city", event.target.value)} /></Field>
          <Field label="Region"><input className={inputClass} required value={shipping.pickupAddress.region} onChange={(event) => updateAddress("region", event.target.value)} /></Field>
          <Field label="Country code"><input className={inputClass} required minLength={2} maxLength={2} value={shipping.pickupAddress.country} onChange={(event) => updateAddress("country", event.target.value.toUpperCase())} /></Field>
          <Field label="Delivery regions (comma-separated)"><input className={inputClass} required placeholder="Douala, Littoral" value={shipping.deliveryRegions.join(", ")} onChange={(event) => setShipping((current) => ({ ...current, deliveryRegions: event.target.value.split(",").map((value) => value.trim()).filter(Boolean) }))} /></Field>
          <Field label="Default delivery fee (CFA)"><input className={inputClass} type="number" min="0" required value={shipping.deliveryFee} onChange={(event) => setShipping((current) => ({ ...current, deliveryFee: Number(event.target.value) }))} /></Field>
          <Field label="Free delivery above (CFA, optional)"><input className={inputClass} type="number" min="0" value={shipping.freeDeliveryThreshold ?? ""} onChange={(event) => setShipping((current) => ({ ...current, freeDeliveryThreshold: event.target.value === "" ? null : Number(event.target.value) }))} /></Field>
          <Field label="Estimated delivery days"><input className={inputClass} type="number" min="1" max="90" required value={shipping.estimatedDeliveryDays} onChange={(event) => setShipping((current) => ({ ...current, estimatedDeliveryDays: Number(event.target.value) }))} /></Field>
          <div className="sm:col-span-2">
            <Field label="Delivery instructions (optional)"><textarea className={inputClass} rows={3} maxLength={1000} value={shipping.deliveryInstructions ?? ""} onChange={(event) => setShipping((current) => ({ ...current, deliveryInstructions: event.target.value }))} /></Field>
          </div>
        </div>
        <button type="submit" disabled={savingDetails} className="rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground disabled:opacity-50">
          {savingDetails ? "Saving…" : "Save shipping details"}
        </button>
      </form>

      <section className="space-y-4 rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Store carriers</h2>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">Manage delivery companies used by this store. These carriers appear in the carrier field while creating or editing your product offers.</p>
          </div>
          {!showCarrierForm && <button type="button" onClick={openNewCarrierForm} className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground"><Add fontSize="small" /> Add carrier</button>}
        </div>

        {showCarrierForm && (
          <form onSubmit={saveCarrier} className="space-y-5 rounded-xl border border-border bg-background p-4 sm:p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-semibold">{editingCarrierId ? "Edit carrier" : "Add a carrier"}</h3>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">Carrier coverage and charges are used by your store’s offer fields.</p>
              </div>
              <button type="button" onClick={resetCarrierForm} aria-label="Close carrier form" className="rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground"><Remove fontSize="small" /></button>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Carrier name"><input className={inputClass} required maxLength={120} value={carrierDraft.name} onChange={(event) => setCarrierDraft((current) => ({ ...current, name: event.target.value }))} /></Field>
              <Field label="Contact number"><input className={inputClass} required maxLength={40} value={carrierDraft.contact} onChange={(event) => setCarrierDraft((current) => ({ ...current, contact: event.target.value }))} /></Field>
              <Field label="Contact email (optional)"><input className={inputClass} type="email" maxLength={160} value={carrierDraft.email} onChange={(event) => setCarrierDraft((current) => ({ ...current, email: event.target.value }))} /></Field>
              <Field label="Cost per kg (CFA)"><input className={inputClass} type="number" step="0.01" min="0" required value={carrierDraft.costWeight} onChange={(event) => setCarrierDraft((current) => ({ ...current, costWeight: Number(event.target.value) }))} /></Field>
            </div>

            <div className="space-y-3">
              <div>
                <h4 className="text-sm font-semibold">Coverage and rates</h4>
                <p className="mt-1 text-xs text-muted-foreground">Add each region this carrier serves with its base rate and estimated delivery time.</p>
              </div>
              {carrierDraft.regionsServed.map((region, index) => (
                <div key={index} className="grid gap-3 rounded-lg border border-border p-3 sm:grid-cols-[1.1fr_0.8fr_1fr_auto] sm:items-end">
                  <Field label="Region"><input className={inputClass} required value={region.region} onChange={(event) => updateCarrierRegion(index, "region", event.target.value)} /></Field>
                  <Field label="Base rate (CFA)"><input className={inputClass} type="number" min="0" step="0.01" required value={region.basePrice} onChange={(event) => updateCarrierRegion(index, "basePrice", event.target.value)} /></Field>
                  <Field label="Delivery estimate"><input className={inputClass} required placeholder="1–2 days" value={region.averageDeliveryTime} onChange={(event) => updateCarrierRegion(index, "averageDeliveryTime", event.target.value)} /></Field>
                  <button type="button" disabled={carrierDraft.regionsServed.length === 1} aria-label={`Remove ${region.region || "region"}`} onClick={() => setCarrierDraft((current) => ({ ...current, regionsServed: current.regionsServed.filter((_, row) => row !== index) }))} className="mb-1 rounded-lg border border-border p-2 text-muted-foreground hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40"><Remove fontSize="small" /></button>
                </div>
              ))}
              <button type="button" onClick={() => setCarrierDraft((current) => ({ ...current, regionsServed: [...current.regionsServed, { region: "", basePrice: 0, averageDeliveryTime: "" }] }))} className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-sm font-medium hover:bg-muted"><Add fontSize="small" /> Add delivery region</button>
            </div>
            <div className="flex flex-wrap gap-2 border-t border-border pt-4">
              <button type="submit" disabled={savingCarrier} className="rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50">{savingCarrier ? "Saving…" : editingCarrierId ? "Save carrier" : "Add store carrier"}</button>
              <button type="button" onClick={resetCarrierForm} className="rounded-xl border border-border px-5 py-2.5 text-sm font-medium hover:bg-muted">Cancel</button>
            </div>
          </form>
        )}

        {carriers.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-background px-5 py-10 text-center">
            <LocalShipping className="mx-auto text-muted-foreground" />
            <p className="mt-3 text-sm font-medium">No carriers for this store yet</p>
            <p className="mx-auto mt-1 max-w-md text-sm leading-6 text-muted-foreground">Add a carrier to make it available in this store’s product offer form. It will not be shared with other stores.</p>
            {!showCarrierForm && <button type="button" onClick={openNewCarrierForm} className="mt-4 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground">Add your first carrier</button>}
          </div>
        ) : (
          <div className="grid gap-3 lg:grid-cols-2">
            {carriers.map((carrier) => (
              <article key={carrier._id} className="rounded-xl border border-border bg-background p-4 transition-colors hover:border-primary/30">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><LocalShipping fontSize="small" /></div>
                    <div className="min-w-0">
                      <h3 className="truncate font-semibold">{carrier.name}</h3>
                      <p className="mt-0.5 text-xs text-muted-foreground">{[carrier.contact, carrier.email].filter(Boolean).join(" · ")}</p>
                    </div>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <button type="button" onClick={() => openEditCarrierForm(carrier)} aria-label={`Edit ${carrier.name}`} className="rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground"><EditOutlined fontSize="small" /></button>
                    <button type="button" onClick={() => setDeleteTarget(carrier)} aria-label={`Delete ${carrier.name}`} className="rounded-lg p-2 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"><DeleteOutline fontSize="small" /></button>
                  </div>
                </div>
                <p className="mt-3 text-sm font-medium">{Number(carrier.costWeight ?? 0).toLocaleString()} CFA / kg</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {(carrier.regionsServed ?? []).map((region, index) => <span key={`${region.region}-${index}`} className="rounded-full bg-muted px-2.5 py-1 text-xs text-muted-foreground">{region.region} · {Number(region.basePrice ?? 0).toLocaleString()} CFA · {region.averageDeliveryTime}</span>)}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={removeCarrier}
        title="Delete store carrier"
        message={`Delete ${deleteTarget?.name ?? "this carrier"}? A carrier already used in a product offer must first be removed from that offer.`}
        confirmLabel={deleting ? "Deleting…" : "Delete carrier"}
      />
    </div>
  );
}
