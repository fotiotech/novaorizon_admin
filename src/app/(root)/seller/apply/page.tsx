"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import {
  applyAsSeller,
  createMySellerStore,
  getMySeller,
  getMySellerStores,
  getSelectedSellerStoreId,
  setSelectedSellerStoreId,
  type SellerApplicationInput,
} from "@/lib/api/seller";
import { useAuth } from "@/hooks/useAuth";

const inputClass = "w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-primary";
const emptyForm: SellerApplicationInput = {
  businessName: "",
  legalName: "",
  email: "",
  phone: "",
  website: "",
  registrationNumber: "",
  pickupAddress: { street: "", city: "", region: "", country: "CM" },
  deliveryFee: 0,
  freeDeliveryThreshold: null,
  deliveryRegions: [],
  estimatedDeliveryDays: 3,
  deliveryInstructions: "",
};

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block space-y-1.5"><span className="text-sm font-medium">{label}</span>{children}</label>;
}

export default function SellerApplicationPage() {
  const router = useRouter();
  const { refresh, user } = useAuth();
  const [form, setForm] = useState<SellerApplicationInput>(emptyForm);
  const [status, setStatus] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let mounted = true;
    (async () => {
      const stores = await getMySellerStores();
      const requestedId = new URLSearchParams(window.location.search).get("storeId");
      const selectedId = requestedId || getSelectedSellerStoreId();
      let store = stores.find((entry: any) => String(entry._id) === selectedId) ?? stores[0];
      if (!store) {
        const storeName = user?.name ? `${user.name}'s Store` : "My Store";
        store = await createMySellerStore(storeName);
        await refresh();
      }
      if (!store?._id) return;
      const storeId = String(store._id);
      setSelectedSellerStoreId(storeId);
      const seller = await getMySeller(storeId);
      if (!mounted || !seller) return;
      setStatus(seller.status);
      setStatusNote(seller.statusNote ?? "");
      setForm({
        ...emptyForm,
        ...seller,
        email: seller.email || user?.email || "",
        deliveryRegions: seller.deliveryRegions ?? [],
        pickupAddress: { ...emptyForm.pickupAddress, ...seller.pickupAddress },
      });
      if (seller.status === "approved") router.replace(user?.role === "admin" ? "/seller/shipping" : "/dashboard/overview");
    })().catch((error) => {
        if (error?.response?.status === 401) {
          router.replace(`/auth/login?callbackUrl=${encodeURIComponent("/seller/apply")}`);
        } else {
          toast.error("Could not load your store setup.");
        }
      })
      .finally(() => mounted && setLoading(false));
    return () => { mounted = false; };
  }, [refresh, router, user?.email, user?.name]);

  const updateAddress = (key: keyof SellerApplicationInput["pickupAddress"], value: string) => {
    setForm((current) => ({ ...current, pickupAddress: { ...current.pickupAddress, [key]: value } }));
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      const seller = await applyAsSeller({
        ...form,
        deliveryRegions: Array.isArray(form.deliveryRegions)
          ? form.deliveryRegions
          : String(form.deliveryRegions).split(",").map((region) => region.trim()).filter(Boolean),
      });
      setStatus(seller.status);
      setStatusNote(seller.statusNote ?? "");
      await refresh();
      if (seller.status === "approved") {
        toast.success("Your store is active. You can start listing products.");
        router.replace("/dashboard/overview");
      } else {
        toast.success("Store details saved. Verify your email to activate it.");
      }
    } catch (error: any) {
      const fieldErrors = error?.response?.data?.fieldErrors;
      const message = error?.response?.data?.error;
      toast.error(message || Object.values(fieldErrors ?? {}).flat().join(" ") || "Could not save your store details.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="py-20 text-center text-sm text-muted-foreground">Loading store setup…</div>;

  if (status === "pending") {
    return (
      <section className="mx-auto max-w-2xl rounded-2xl border border-border bg-card p-6 shadow-sm sm:p-8">
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">Seller account</p>
        <h1 className="mt-2 text-2xl font-semibold">Activating {form.businessName}</h1>
        <p className="mt-3 text-sm leading-6 text-muted-foreground">Your store setup is complete. Seller tools are opening now.</p>
      </section>
    );
  }

  if (status === "suspended") {
    return (
      <section className="mx-auto max-w-2xl rounded-2xl border border-destructive/25 bg-card p-6 shadow-sm sm:p-8">
        <p className="text-xs font-semibold uppercase tracking-wider text-destructive">Store suspended</p>
        <h1 className="mt-2 text-2xl font-semibold">{form.businessName}</h1>
        <p className="mt-3 text-sm leading-6 text-muted-foreground">{statusNote || "This store is suspended. Contact Novaorizon support before changing account details."}</p>
      </section>
    );
  }

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-6">
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">Sell on Novaorizon</p>
        <h1 className="mt-2 text-2xl font-semibold sm:text-3xl">Set up your seller account</h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">Seller accounts are free during the initial launch. Complete your store and delivery details to start listing products in the shared catalog. You arrange delivery and collect cash from customers directly.</p>
      </div>

      {status === "rejected" && (
        <div className="mb-5 rounded-xl border border-amber-300/60 bg-amber-50 p-4 text-sm text-amber-900 dark:bg-amber-950/30 dark:text-amber-100">
          <p className="font-semibold">Update your store details</p>
          <p className="mt-1">{statusNote || "Please review your information and resubmit."}</p>
        </div>
      )}

      {status === "draft" && (
        <div className="mb-5 rounded-xl border border-amber-300/60 bg-amber-50 p-4 text-sm text-amber-900 dark:bg-amber-950/30 dark:text-amber-100">
          <p className="font-semibold">Store setup is not active yet</p>
          <p className="mt-1">Complete the required details below. If they are already complete, verify the account email to activate this store.</p>
        </div>
      )}

      <form onSubmit={submit} className="space-y-6 rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-7">
        <section className="grid gap-4 sm:grid-cols-2">
          <Field label="Store name"><input className={inputClass} required value={form.businessName} onChange={(e) => setForm({ ...form, businessName: e.target.value })} /></Field>
          <Field label="Legal business name"><input className={inputClass} required value={form.legalName} onChange={(e) => setForm({ ...form, legalName: e.target.value })} /></Field>
          <Field label="Contact email"><input className={inputClass} type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
          <Field label="Phone"><input className={inputClass} type="tel" required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
          <Field label="Website (optional)"><input className={inputClass} type="url" value={form.website ?? ""} onChange={(e) => setForm({ ...form, website: e.target.value })} /></Field>
          <Field label="Registration number (optional)"><input className={inputClass} value={form.registrationNumber ?? ""} onChange={(e) => setForm({ ...form, registrationNumber: e.target.value })} /></Field>
        </section>

        <section className="space-y-4 border-t border-border pt-5">
          <div>
            <h2 className="font-semibold">Shipping details</h2>
            <p className="mt-1 text-sm text-muted-foreground">Set your pickup point, delivery coverage, and default store delivery terms. After activation, manage carriers from Store → Shipping details.</p>
          </div>
          <Field label="Pickup address"><input className={inputClass} required value={form.pickupAddress.street} onChange={(e) => updateAddress("street", e.target.value)} /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="City"><input className={inputClass} required value={form.pickupAddress.city} onChange={(e) => updateAddress("city", e.target.value)} /></Field>
            <Field label="Region"><input className={inputClass} required value={form.pickupAddress.region} onChange={(e) => updateAddress("region", e.target.value)} /></Field>
            <Field label="Country code (ISO 2-letter)"><input className={inputClass} required maxLength={2} value={form.pickupAddress.country} onChange={(e) => updateAddress("country", e.target.value.toUpperCase())} /></Field>
            <Field label="Delivery regions (comma-separated)"><input className={inputClass} required placeholder="Douala, Littoral" value={form.deliveryRegions.join(", ")} onChange={(e) => setForm({ ...form, deliveryRegions: e.target.value.split(",").map((region) => region.trim()).filter(Boolean) })} /></Field>
            <Field label="Delivery fee (CFA)"><input className={inputClass} type="number" min="0" required value={form.deliveryFee} onChange={(e) => setForm({ ...form, deliveryFee: Number(e.target.value) })} /></Field>
            <Field label="Free delivery above (CFA, optional)"><input className={inputClass} type="number" min="0" value={form.freeDeliveryThreshold ?? ""} onChange={(e) => setForm({ ...form, freeDeliveryThreshold: e.target.value === "" ? null : Number(e.target.value) })} /></Field>
            <Field label="Estimated delivery days"><input className={inputClass} type="number" min="1" max="90" required value={form.estimatedDeliveryDays} onChange={(e) => setForm({ ...form, estimatedDeliveryDays: Number(e.target.value) })} /></Field>
          </div>
          <Field label="Delivery instructions (optional)"><textarea className={inputClass} rows={3} value={form.deliveryInstructions ?? ""} onChange={(e) => setForm({ ...form, deliveryInstructions: e.target.value })} /></Field>
        </section>

        <button type="submit" disabled={saving} className="w-full rounded-xl bg-primary px-4 py-3 font-semibold text-primary-foreground disabled:opacity-50 sm:w-auto">
          {saving ? "Saving…" : status === "rejected" ? "Activate seller account" : "Activate seller account"}
        </button>
      </form>
    </div>
  );
}
