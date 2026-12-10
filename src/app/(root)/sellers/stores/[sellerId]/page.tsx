"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useParams } from "next/navigation";
import toast from "react-hot-toast";
import { cancelAdminSellerFulfillment, getAdminSellerStore, reconcileAdminSellerPayoutBatch, transferAdminSellerStoreOwner, updateAdminSellerStatus, updateAdminSellerStore } from "@/lib/api/seller";
import StatePill from "@/components/seller/StatePill";

const inputClass = "w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15";

export default function SellerStoreDetailsPage() {
  const params = useParams<{ sellerId: string }>();
  const sellerId = String(params.sellerId ?? "");
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [action, setAction] = useState<"approved" | "suspended" | null>(null);
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [cancelTarget, setCancelTarget] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [payoutBusy, setPayoutBusy] = useState<string | null>(null);
  const [payoutTarget, setPayoutTarget] = useState<{ batch: any; status: "paid" | "failed" } | null>(null);
  const [payoutNote, setPayoutNote] = useState("");
  const [ownerEmail, setOwnerEmail] = useState("");
  const [ownerTransferBusy, setOwnerTransferBusy] = useState(false);
  const [ownerTransferConfirm, setOwnerTransferConfirm] = useState(false);
  const [detailsDraft, setDetailsDraft] = useState<any>(null);
  const [detailsSaving, setDetailsSaving] = useState(false);

  const reload = useCallback(async () => {
    try {
      setData(await getAdminSellerStore(sellerId));
    } catch (error: any) {
      toast.error(error?.response?.data?.error || "Could not load this store.");
    } finally {
      setLoading(false);
    }
  }, [sellerId]);

  useEffect(() => { void reload(); }, [reload]);

  const saveStatus = async () => {
    if (!action || reason.trim().length < 3) return;
    setSaving(true);
    try {
      await updateAdminSellerStatus(sellerId, action, reason.trim());
      toast.success(action === "suspended" ? "Store suspended; its offers are no longer available." : "Store reactivated.");
      setAction(null);
      setReason("");
      await reload();
    } catch (error: any) {
      toast.error(error?.response?.data?.error || "Could not update store status.");
    } finally {
      setSaving(false);
    }
  };

  const cancelFulfillment = async () => {
    if (!cancelTarget || cancelReason.trim().length < 3) return;
    setSaving(true);
    try {
      await cancelAdminSellerFulfillment(sellerId, cancelTarget, cancelReason.trim());
      toast.success("Seller fulfillment cancelled and reserved stock released.");
      setCancelTarget(null);
      setCancelReason("");
      await reload();
    } catch (error: any) {
      toast.error(error?.response?.data?.error || "Could not cancel this fulfillment.");
    } finally {
      setSaving(false);
    }
  };

  const reconcilePayoutBatch = async () => {
    if (!payoutTarget || payoutNote.trim().length < 3) return;
    const { batch, status } = payoutTarget;
    setPayoutBusy(batch._id);
    try {
      await reconcileAdminSellerPayoutBatch(batch._id, status, payoutNote.trim());
      toast.success(`Weekly payout batch reconciled as ${status}.`);
      setPayoutTarget(null);
      setPayoutNote("");
      await reload();
    } catch (error: any) {
      toast.error(error?.response?.data?.error || "Could not reconcile this payout batch.");
    } finally {
      setPayoutBusy(null);
    }
  };

  const transferOwner = async () => {
    if (!ownerEmail.trim()) return;
    setOwnerTransferBusy(true);
    try {
      await transferAdminSellerStoreOwner(sellerId, ownerEmail);
      toast.success("Store ownership transferred to the seller account.");
      setOwnerEmail("");
      setOwnerTransferConfirm(false);
      await reload();
    } catch (error: any) {
      toast.error(error?.response?.data?.error || "Could not transfer store ownership.");
    } finally {
      setOwnerTransferBusy(false);
    }
  };

  const saveStoreDetails = async (event: FormEvent) => {
    event.preventDefault();
    if (!detailsDraft) return;
    setDetailsSaving(true);
    try {
      await updateAdminSellerStore(sellerId, {
        ...detailsDraft,
        deliveryRegions: String(detailsDraft.deliveryRegions ?? "").split(",").map((region: string) => region.trim()).filter(Boolean),
        deliveryFee: Number(detailsDraft.deliveryFee),
        freeDeliveryThreshold: detailsDraft.freeDeliveryThreshold === "" ? null : Number(detailsDraft.freeDeliveryThreshold),
        estimatedDeliveryDays: Number(detailsDraft.estimatedDeliveryDays),
      });
      toast.success("Store details updated.");
      setDetailsDraft(null);
      await reload();
    } catch (error: any) {
      const fieldErrors = error?.response?.data?.fieldErrors;
      toast.error(error?.response?.data?.error || Object.values(fieldErrors ?? {}).flat().join(" ") || "Could not update store details.");
    } finally {
      setDetailsSaving(false);
    }
  };

  if (loading) return <p className="py-20 text-center text-sm text-muted-foreground">Loading store…</p>;
  if (!data?.seller) return <div className="space-y-4"><Link href="/sellers/stores" className="text-sm text-primary">← Seller stores</Link><p className="py-16 text-center text-sm text-muted-foreground">Store not found.</p></div>;

  const { seller, listings = [], orders = [], payoutBatches = [] } = data;
  const owner = typeof seller.ownerUserId === "object" ? seller.ownerUserId : {};
  const suspended = seller.status === "suspended";
  const startEditDetails = () => setDetailsDraft({
    businessName: seller.businessName ?? "",
    legalName: seller.legalName ?? "",
    email: seller.email ?? "",
    phone: seller.phone ?? "",
    website: seller.website ?? "",
    registrationNumber: seller.registrationNumber ?? "",
    pickupAddress: {
      street: seller.pickupAddress?.street ?? "",
      city: seller.pickupAddress?.city ?? "",
      region: seller.pickupAddress?.region ?? "",
      country: seller.pickupAddress?.country ?? "CM",
    },
    deliveryRegions: (seller.deliveryRegions ?? []).join(", "),
    deliveryFee: Number(seller.deliveryFee ?? 0),
    freeDeliveryThreshold: seller.freeDeliveryThreshold == null ? "" : Number(seller.freeDeliveryThreshold),
    estimatedDeliveryDays: Number(seller.estimatedDeliveryDays ?? 3),
    deliveryInstructions: seller.deliveryInstructions ?? "",
  });

  return (
    <div className="space-y-6">
      <Link href="/sellers/stores" className="text-sm font-medium text-primary">← Seller stores</Link>
      <section className="rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-primary">Store details</p>
            <h1 className="mt-2 text-2xl font-semibold">{seller.businessName}</h1>
            <p className="mt-1 text-sm text-muted-foreground">{seller.legalName} · {seller.slug}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={startEditDetails} className="rounded-lg border border-border px-4 py-2.5 text-sm font-semibold hover:bg-muted">Edit store</button>
            {seller.status !== "draft" && (
              <button
                type="button"
                onClick={() => { setReason(""); setAction(suspended ? "approved" : "suspended"); }}
                className={`rounded-lg px-4 py-2.5 text-sm font-semibold ${suspended ? "bg-primary text-primary-foreground" : "border border-destructive/30 text-destructive hover:bg-destructive/5"}`}
              >
                {suspended ? "Reactivate store" : "Suspend store"}
              </button>
            )}
          </div>
        </div>
        {seller.statusNote && <p className="mt-4 rounded-lg bg-muted p-3 text-sm">Current status note: {seller.statusNote}</p>}
        <div className="mt-5 grid gap-4 border-t border-border pt-5 sm:grid-cols-2 lg:grid-cols-3">
          <Info label="Status" value={seller.status === "approved" ? "Active" : seller.status === "draft" ? "Setup incomplete" : String(seller.status)} />
          <Info label="Account owner" value={owner.name || "—"} />
          <Info label="Owner email" value={owner.email || seller.email} />
          <Info label="Store phone" value={seller.phone || "—"} />
          <Info label="Payout recipient" value={seller.payoutDetails?.beneficiaryName || "Not set"} />
          <Info label="Payout phone / operator" value={seller.payoutDetails?.phone ? `${seller.payoutDetails.phone} · ${seller.payoutDetails.operator}` : "Not set"} />
          <Info label="Pickup address" value={`${seller.pickupAddress?.street || ""}, ${seller.pickupAddress?.city || ""}, ${seller.pickupAddress?.region || ""}, ${seller.pickupAddress?.country || ""}`} />
          <Info label="Delivery regions" value={(seller.deliveryRegions ?? []).join(", ") || "—"} />
        </div>
      </section>

      {detailsDraft && (
        <section className="rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-7">
          <div className="mb-5">
            <h2 className="text-lg font-semibold">Edit store details</h2>
            <p className="mt-1 text-sm text-muted-foreground">Update the store profile and shipping defaults. Ownership and payout details have their own controls.</p>
          </div>
          <form onSubmit={saveStoreDetails} className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <EditField label="Store name"><input className={inputClass} required maxLength={120} value={detailsDraft.businessName} onChange={(event) => setDetailsDraft({ ...detailsDraft, businessName: event.target.value })} /></EditField>
              <EditField label="Legal business name"><input className={inputClass} required maxLength={160} value={detailsDraft.legalName} onChange={(event) => setDetailsDraft({ ...detailsDraft, legalName: event.target.value })} /></EditField>
              <EditField label="Contact email"><input className={inputClass} type="email" required value={detailsDraft.email} onChange={(event) => setDetailsDraft({ ...detailsDraft, email: event.target.value })} /></EditField>
              <EditField label="Phone"><input className={inputClass} required value={detailsDraft.phone} onChange={(event) => setDetailsDraft({ ...detailsDraft, phone: event.target.value })} /></EditField>
              <EditField label="Website (optional)"><input className={inputClass} type="url" value={detailsDraft.website} onChange={(event) => setDetailsDraft({ ...detailsDraft, website: event.target.value })} /></EditField>
              <EditField label="Registration number (optional)"><input className={inputClass} value={detailsDraft.registrationNumber} onChange={(event) => setDetailsDraft({ ...detailsDraft, registrationNumber: event.target.value })} /></EditField>
            </div>
            <div className="space-y-4 border-t border-border pt-5">
              <h3 className="font-semibold">Shipping details</h3>
              <div className="grid gap-4 sm:grid-cols-2">
                <EditField label="Pickup street"><input className={inputClass} required value={detailsDraft.pickupAddress.street} onChange={(event) => setDetailsDraft({ ...detailsDraft, pickupAddress: { ...detailsDraft.pickupAddress, street: event.target.value } })} /></EditField>
                <EditField label="Pickup city"><input className={inputClass} required value={detailsDraft.pickupAddress.city} onChange={(event) => setDetailsDraft({ ...detailsDraft, pickupAddress: { ...detailsDraft.pickupAddress, city: event.target.value } })} /></EditField>
                <EditField label="Pickup region"><input className={inputClass} required value={detailsDraft.pickupAddress.region} onChange={(event) => setDetailsDraft({ ...detailsDraft, pickupAddress: { ...detailsDraft.pickupAddress, region: event.target.value } })} /></EditField>
                <EditField label="Country code"><input className={inputClass} required minLength={2} maxLength={2} value={detailsDraft.pickupAddress.country} onChange={(event) => setDetailsDraft({ ...detailsDraft, pickupAddress: { ...detailsDraft.pickupAddress, country: event.target.value.toUpperCase() } })} /></EditField>
                <EditField label="Delivery regions (comma-separated)"><input className={inputClass} required value={detailsDraft.deliveryRegions} onChange={(event) => setDetailsDraft({ ...detailsDraft, deliveryRegions: event.target.value })} /></EditField>
                <EditField label="Default delivery fee (CFA)"><input className={inputClass} type="number" min="0" required value={detailsDraft.deliveryFee} onChange={(event) => setDetailsDraft({ ...detailsDraft, deliveryFee: event.target.value })} /></EditField>
                <EditField label="Free delivery above (optional)"><input className={inputClass} type="number" min="0" value={detailsDraft.freeDeliveryThreshold} onChange={(event) => setDetailsDraft({ ...detailsDraft, freeDeliveryThreshold: event.target.value })} /></EditField>
                <EditField label="Estimated delivery days"><input className={inputClass} type="number" min="1" max="90" required value={detailsDraft.estimatedDeliveryDays} onChange={(event) => setDetailsDraft({ ...detailsDraft, estimatedDeliveryDays: event.target.value })} /></EditField>
                <div className="sm:col-span-2"><EditField label="Delivery instructions (optional)"><textarea className={inputClass} rows={3} maxLength={1000} value={detailsDraft.deliveryInstructions} onChange={(event) => setDetailsDraft({ ...detailsDraft, deliveryInstructions: event.target.value })} /></EditField></div>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 border-t border-border pt-4">
              <button type="submit" disabled={detailsSaving} className="rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50">{detailsSaving ? "Saving…" : "Save store details"}</button>
              <button type="button" disabled={detailsSaving} onClick={() => setDetailsDraft(null)} className="rounded-lg border border-border px-4 py-2.5 text-sm font-medium hover:bg-muted">Cancel</button>
            </div>
          </form>
        </section>
      )}

      <section className="rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-6">
        <h2 className="text-lg font-semibold">Transfer store ownership</h2>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
          Assign this store to an existing seller or admin account. Its listings, orders, and payout history stay with the store and become available to the new owner.
        </p>
        <form onSubmit={(event) => { event.preventDefault(); setOwnerTransferConfirm(true); }} className="mt-4 flex flex-col gap-3 sm:flex-row">
          <input
            type="email"
            required
            value={ownerEmail}
            onChange={(event) => setOwnerEmail(event.target.value)}
            placeholder="Seller or admin account email"
            aria-label="Seller or admin account email"
            className={`${inputClass} min-w-0 flex-1`}
          />
          <button
            type="submit"
            disabled={ownerTransferBusy || !ownerEmail.trim()}
            className="rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50"
          >
            {ownerTransferBusy ? "Transferring…" : "Transfer store"}
          </button>
        </form>
        {(seller.ownerHistory ?? []).length > 0 && (
          <div className="mt-5 border-t border-border pt-4">
            <h3 className="text-sm font-semibold">Ownership history</h3>
            <div className="mt-2 space-y-2">
              {[...seller.ownerHistory].reverse().map((event: any, index: number) => {
                const from = typeof event.fromUserId === "object" ? event.fromUserId : {};
                const to = typeof event.toUserId === "object" ? event.toUserId : {};
                const actor = typeof event.changedBy === "object" ? event.changedBy : {};
                return (
                  <p key={`${event.at}-${index}`} className="text-xs text-muted-foreground">
                    {from.email || "Previous owner"} → {to.email || "New owner"} · {event.at ? new Date(event.at).toLocaleString() : ""} · by {actor.name || actor.email || "admin"}
                  </p>
                );
              })}
            </div>
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Catalog listings ({listings.length})</h2>
        {listings.length === 0 ? <p className="rounded-xl border border-border bg-card p-5 text-sm text-muted-foreground">No listings.</p> : (
          <div className="overflow-x-auto rounded-xl border border-border bg-card">
            <table className="w-full min-w-[620px] text-left text-sm">
              <thead className="bg-muted/50 text-xs uppercase text-muted-foreground"><tr><th className="p-3">Product</th><th className="p-3">SKU</th><th className="p-3">Price</th><th className="p-3">Stock</th><th className="p-3">Listing</th></tr></thead>
              <tbody>{listings.map((listing: any) => {
                const product = typeof listing.productId === "object" ? listing.productId : {};
                return <tr key={listing._id} className="border-t border-border"><td className="p-3 font-medium">{product.name || "Unknown product"}</td><td className="p-3">{listing.sellerSku || "—"}</td><td className="p-3">{Number(listing.price || 0).toLocaleString()} CFA</td><td className="p-3">{listing.quantity ?? 0} · {listing.reserved ?? 0} reserved</td><td className="p-3">{listing.isActive ? "Active" : "Paused"}</td></tr>;
              })}</tbody>
            </table>
          </div>
        )}
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold">Weekly payout batches</h2>
          <p className="mt-1 text-sm text-muted-foreground">Monday at 09:00 Africa/Douala. Eligible allocations include each store delivery fee and are held through the 15-business-day return window.</p>
        </div>
        {payoutBatches.length === 0 ? <p className="rounded-xl border border-border bg-card p-5 text-sm text-muted-foreground">No payout batches yet.</p> : payoutBatches.map((batch: any) => (
          <article key={batch._id} className="rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary/30">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-semibold">Week of {batch.periodKey}</p>
                  <StatePill value={batch.status} />
                </div>
                <p className="mt-1 break-all font-mono text-[11px] text-muted-foreground">{batch.processingNumber}</p>
                <p className="mt-1 text-xs text-muted-foreground">{batch.allocations?.length ?? 0} orders · {batch.destination?.phone || "Recipient unavailable"}</p>
              </div>
              <p className="text-lg font-semibold tabular-nums">{Number(batch.amount ?? 0).toLocaleString()} CFA</p>
            </div>
            {batch.providerMessage && <p className="mt-2 rounded-lg bg-muted/50 px-3 py-2 text-sm text-muted-foreground">{batch.providerMessage}</p>}
            {["processing", "unknown"].includes(batch.status) && <div className="mt-3 flex flex-wrap gap-2"><button type="button" disabled={payoutBusy === batch._id} onClick={() => { setPayoutNote(""); setPayoutTarget({ batch, status: "paid" }); }} className="rounded-lg border border-border px-3 py-2 text-xs font-medium transition hover:bg-muted disabled:opacity-50">Confirm paid in Monetbil</button><button type="button" disabled={payoutBusy === batch._id} onClick={() => { setPayoutNote(""); setPayoutTarget({ batch, status: "failed" }); }} className="rounded-lg border border-border px-3 py-2 text-xs font-medium transition hover:bg-muted disabled:opacity-50">Confirm failed in Monetbil</button></div>}
          </article>
        ))}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Recent orders ({orders.length})</h2>
        {orders.length === 0 ? <p className="rounded-xl border border-border bg-card p-5 text-sm text-muted-foreground">No seller orders.</p> : orders.map((order: any) => (
          <StoreOrderCard key={order.orderNumber} order={order} onCancel={() => { setCancelReason(""); setCancelTarget(order.orderNumber); }} />
        ))}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Status history</h2>
        {(seller.statusHistory ?? []).length === 0 ? <p className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">No status changes recorded.</p> : (
          <div className="space-y-2">{[...seller.statusHistory].reverse().map((event: any, index: number) => {
            const actor = typeof event.changedBy === "object" ? event.changedBy : {};
            return <div key={`${event.at}-${index}`} className="rounded-xl border border-border bg-card p-4 text-sm"><div className="flex flex-wrap justify-between gap-2"><strong>{event.status === "approved" ? "Activated" : "Suspended"}</strong><span className="text-xs text-muted-foreground">{event.at ? new Date(event.at).toLocaleString() : ""}</span></div><p className="mt-1 text-muted-foreground">{event.note}</p><p className="mt-1 text-xs text-muted-foreground">By {actor.name || actor.email || (event.changedBy ? "an administrator" : "automatic setup")}</p></div>;
          })}</div>
        )}
      </section>

      {action && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) setAction(null); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="seller-status-title" className="w-full max-w-lg rounded-2xl border border-border bg-background p-5 shadow-xl">
            <h2 id="seller-status-title" className="text-lg font-semibold">{action === "suspended" ? "Suspend this store?" : "Reactivate this store?"}</h2>
            <p className="mt-2 text-sm text-muted-foreground">{action === "suspended" ? "Offers will disappear from the storefront and the store cannot receive new orders. Existing fulfillments stay available for resolution." : "The store’s active listings will become available again."}</p>
            <label className="mt-4 block space-y-1.5"><span className="text-sm font-medium">Reason (required)</span><textarea rows={4} maxLength={1000} value={reason} onChange={(event) => setReason(event.target.value)} className={inputClass} placeholder={action === "suspended" ? "Reason for suspension" : "Reason for reactivation"} /></label>
            <div className="mt-5 flex justify-end gap-2"><button type="button" disabled={saving} onClick={() => setAction(null)} className="rounded-lg border border-border px-4 py-2 text-sm">Cancel</button><button type="button" disabled={saving || reason.trim().length < 3} onClick={() => void saveStatus()} className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50">{saving ? "Saving…" : action === "suspended" ? "Suspend store" : "Reactivate store"}</button></div>
          </section>
        </div>
      )}
      {cancelTarget && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) setCancelTarget(null); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="cancel-seller-order-title" className="w-full max-w-lg rounded-2xl border border-border bg-background p-5 shadow-xl">
            <h2 id="cancel-seller-order-title" className="text-lg font-semibold">Cancel fulfillment for order {cancelTarget}?</h2>
            <p className="mt-2 text-sm text-muted-foreground">This cancels only this store’s portion of the order and releases its reserved stock.</p>
            <label className="mt-4 block space-y-1.5"><span className="text-sm font-medium">Reason (required)</span><textarea rows={3} maxLength={1000} value={cancelReason} onChange={(event) => setCancelReason(event.target.value)} className={inputClass} /></label>
            <div className="mt-5 flex justify-end gap-2"><button type="button" disabled={saving} onClick={() => setCancelTarget(null)} className="rounded-lg border border-border px-4 py-2 text-sm">Keep fulfillment</button><button type="button" disabled={saving || cancelReason.trim().length < 3} onClick={() => void cancelFulfillment()} className="rounded-lg bg-destructive px-4 py-2 text-sm font-semibold text-destructive-foreground disabled:opacity-50">{saving ? "Saving…" : "Cancel fulfillment"}</button></div>
          </section>
        </div>
      )}
      {payoutTarget && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !payoutBusy) setPayoutTarget(null); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="payout-reconcile-title" className="w-full max-w-lg rounded-2xl border border-border bg-background p-5 shadow-xl">
            <h2 id="payout-reconcile-title" className="text-lg font-semibold">Confirm Monetbil payout status</h2>
            <p className="mt-2 text-sm text-muted-foreground">Check week {payoutTarget.batch.periodKey} in Monetbil, then record the confirmed result and a short note.</p>
            <label className="mt-4 block space-y-1.5">
              <span className="text-sm font-medium">Reconciliation note</span>
              <textarea rows={3} maxLength={1000} value={payoutNote} onChange={(event) => setPayoutNote(event.target.value)} className={inputClass} placeholder="What did you confirm in Monetbil?" />
            </label>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" disabled={Boolean(payoutBusy)} onClick={() => setPayoutTarget(null)} className="rounded-lg border border-border px-4 py-2 text-sm transition hover:bg-muted">Cancel</button>
              <button type="button" disabled={Boolean(payoutBusy) || payoutNote.trim().length < 3} onClick={() => void reconcilePayoutBatch()} className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50">
                {payoutBusy ? "Saving…" : `Record ${payoutTarget.status}`}
              </button>
            </div>
          </section>
        </div>
      )}
      {ownerTransferConfirm && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !ownerTransferBusy) {
              setOwnerTransferConfirm(false);
            }
          }}
        >
          <section role="dialog" aria-modal="true" aria-labelledby="transfer-owner-title" className="w-full max-w-lg rounded-2xl border border-border bg-background p-5 shadow-xl">
            <h2 id="transfer-owner-title" className="text-lg font-semibold">Transfer this store?</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              The seller account <strong className="font-semibold text-foreground">{ownerEmail}</strong> will own the store and manage its listings, orders, and payout details. The store’s history stays attached.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" disabled={ownerTransferBusy} onClick={() => setOwnerTransferConfirm(false)} className="rounded-lg border border-border px-4 py-2 text-sm transition hover:bg-muted">Keep current owner</button>
              <button type="button" disabled={ownerTransferBusy} onClick={() => void transferOwner()} className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50">
                {ownerTransferBusy ? "Transferring…" : "Confirm transfer"}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

function StoreOrderCard({ order, onCancel }: {
  order: any;
  onCancel: () => void;
}) {
  const payment = order.fulfillment?.payment;
  const isCod = String(payment?.method ?? "").toLowerCase().replace(/[^a-z]/g, "") === "cashondelivery";
  const canCancel = isCod && order.orderStatus !== "cancelled" &&
    ["awaiting_seller_confirmation", "accepted", "preparing", "ready_for_pickup", "delivery_failed"].includes(order.fulfillment?.status);
  return (
    <article className="rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary/30">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold">Order {order.orderNumber}</p>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">{order.customer?.firstName} {order.customer?.lastName} · {order.customer?.phone || order.customer?.email}</p>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <StatePill value={order.fulfillment?.status} />
          {order.fulfillment?.returnStatus && order.fulfillment.returnStatus !== "not_requested" && <StatePill value={order.fulfillment.returnStatus} label={`Return · ${String(order.fulfillment.returnStatus).replaceAll("_", " ")}`} />}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-baseline justify-between gap-2 border-t border-border pt-3">
        <p className="text-sm font-semibold tabular-nums">{isCod ? "COD amount" : "Store allocation"} · {Number(payment?.amount ?? order.fulfillment?.codAmount ?? 0).toLocaleString()} CFA</p>
        <p className="text-xs text-muted-foreground">Includes {Number(order.fulfillment?.deliveryFee || 0).toLocaleString()} CFA delivery</p>
      </div>
      {!isCod && payment?.provider === "monetbil" && <p className="mt-2 text-xs text-muted-foreground">Weekly payout · <StatePill value={payment?.payout?.status} /></p>}
      <p className="mt-3 line-clamp-2 text-xs text-muted-foreground">{(order.items ?? []).map((item: any) => `${item.quantity} × ${item.name}`).join(" · ")}</p>
      {order.fulfillment?.statusNote && <p className="mt-2 text-xs text-muted-foreground">Note: {order.fulfillment.statusNote}</p>}
      {canCancel && <button type="button" onClick={onCancel} className="mt-3 rounded-lg border border-destructive/30 px-3 py-2 text-xs font-medium text-destructive transition hover:bg-destructive/5">Cancel this fulfillment</button>}
    </article>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return <div><p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p><p className="mt-1 text-sm font-medium">{value}</p></div>;
}

function EditField({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block space-y-1.5"><span className="text-sm font-medium">{label}</span>{children}</label>;
}
