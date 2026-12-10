"use client";

import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { getSellerOrders, updateSellerOrder } from "@/lib/api/seller";
import StatePill from "@/components/seller/StatePill";

const nextAction: Record<string, { label: string; next: string } | null> = {
  awaiting_seller_confirmation: { label: "Accept order", next: "accepted" },
  accepted: { label: "Start preparing", next: "preparing" },
  preparing: { label: "Ready for delivery", next: "ready_for_pickup" },
  ready_for_pickup: { label: "Start delivery", next: "out_for_delivery" },
  out_for_delivery: { label: "Delivered · record COD", next: "delivered" },
  delivery_failed: { label: "Retry delivery", next: "out_for_delivery" },
  delivered: null,
  cancelled: null,
};

function humanize(value: string) {
  return String(value ?? "").replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export default function SellerOrdersPage() {
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyOrder, setBusyOrder] = useState<string | null>(null);

  const reload = useCallback(async () => setOrders(await getSellerOrders()), []);

  useEffect(() => {
    reload().catch(() => toast.error("Could not load seller orders."))
      .finally(() => setLoading(false));
  }, [reload]);

  const update = async (order: any, status: string) => {
    const isCod = String(order.fulfillment.payment?.method ?? order.paymentMethod).toLowerCase().replace(/[^a-z]/g, "") === "cashondelivery";
    if (status === "cancelled" && !window.confirm("Cancel this seller delivery? The customer will not owe cash for your items.")) return;
    setBusyOrder(order.orderNumber);
    try {
      await updateSellerOrder(order.orderNumber, {
        status,
        codCollected: isCod && status === "delivered",
      });
      toast.success(status === "delivered" && isCod ? "Delivery and COD collection recorded." : status === "delivered" ? "Delivery recorded." : "Order updated.");
      await reload();
    } catch (error: any) {
      toast.error(error?.response?.data?.error || "Could not update this order.");
    } finally {
      setBusyOrder(null);
    }
  };

  const recordCashRefund = async (order: any) => {
    if (!window.confirm("Confirm that your store has now paid the COD refund to the customer? The returned items were already received and verified.")) return;
    setBusyOrder(order.orderNumber);
    try {
      await updateSellerOrder(order.orderNumber, {
        codRefunded: true,
        note: "Store confirmed COD cash refund after receiving and verifying the returned items.",
      });
      toast.success("Cash refund recorded.");
      await reload();
    } catch (error: any) {
      toast.error(error?.response?.data?.error || "Could not record the cash refund.");
    } finally {
      setBusyOrder(null);
    }
  };

  const verifyReturnedItems = async (order: any) => {
    if (!window.confirm("Confirm that your store has received and checked the returned items? The customer’s COD refund becomes due after verification.")) return;
    setBusyOrder(order.orderNumber);
    try {
      await updateSellerOrder(order.orderNumber, {
        returnItemsVerified: true,
        note: "Store received and verified the returned items.",
      });
      toast.success("Returned items verified. The COD refund is now due.");
      await reload();
    } catch (error: any) {
      toast.error(error?.response?.data?.error || "Could not verify the returned items.");
    } finally {
      setBusyOrder(null);
    }
  };

  if (loading) return <p className="py-20 text-center text-sm text-muted-foreground">Loading orders…</p>;

  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">Fulfillment</p>
        <h1 className="mt-2 text-2xl font-semibold sm:text-3xl">Seller orders</h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">Manage only the items assigned to your store. Arrange delivery directly with the customer and collect your COD amount when the order arrives.</p>
        <p className="mt-1 text-xs text-muted-foreground">Paid online allocations are grouped into weekly batches after the 15-business-day return window. Each allocation includes delivery fees.</p>
      </header>

      {orders.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">No seller orders yet.</div>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => {
            const payment = order.fulfillment.payment;
            const isCod = String(payment?.method ?? order.paymentMethod).toLowerCase().replace(/[^a-z]/g, "") === "cashondelivery";
            let action = order.orderStatus === "cancelled" || order.fulfillment.legacyReadOnly
              ? null
              : nextAction[order.fulfillment.status];
            if (!isCod && payment?.status !== "paid") action = null;
            if (!isCod && action?.next === "delivered") action = { ...action, label: "Mark delivered" };
            if (!isCod && action?.next === "cancelled") action = null;
            const busy = busyOrder === order.orderNumber;
            return (
              <article key={`${order.orderNumber}-${order.fulfillment.id}`} className="rounded-2xl border border-border bg-card p-5 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="text-xs text-muted-foreground">Order {order.orderNumber}</p>
                    <h2 className="mt-1 font-semibold">{order.customer.firstName} {order.customer.lastName}</h2>
                    <p className="mt-1 text-sm text-muted-foreground">{order.customer.phone || "No delivery phone supplied"}</p>
                  </div>
                  <div className="text-right">
                    <div className="flex flex-wrap justify-end gap-1.5">
                      <StatePill value={order.fulfillment.status} />
                      {order.fulfillment.returnStatus && order.fulfillment.returnStatus !== "not_requested" && (
                        <StatePill value={order.fulfillment.returnStatus} label={`Return · ${humanize(order.fulfillment.returnStatus)}`} />
                      )}
                    </div>
                    {order.fulfillment.legacyReadOnly ? (
                      <p className="mt-2 text-xs text-muted-foreground">
                        {payment?.method ?? order.paymentMethod} · {humanize(payment?.status ?? order.paymentStatus)} · view only
                      </p>
                    ) : isCod ? (
                      <>
                        <p className="mt-2 text-sm font-semibold">Collect {Number(payment?.amount ?? order.fulfillment.codAmount).toLocaleString()} CFA</p>
                        <p className="text-xs text-muted-foreground">Includes {Number(order.fulfillment.deliveryFee).toLocaleString()} CFA delivery</p>
                      </>
                    ) : payment?.provider === "monetbil" ? (
                      <>
                        <p className="mt-2 text-sm font-semibold">{Number(payment?.amount ?? 0).toLocaleString()} CFA · {humanize(payment?.status ?? "pending")}</p>
                        <p className="text-xs text-muted-foreground">Weekly payout · {humanize(payment?.payout?.status ?? "not_configured")} · includes delivery</p>
                        {payment?.payout?.eligibleAt && payment?.payout?.status === "not_configured" && <p className="text-xs text-muted-foreground">Eligible after {new Date(payment.payout.eligibleAt).toLocaleDateString()}</p>}
                      </>
                    ) : (
                      <>
                        <p className="mt-2 text-sm font-semibold">Payment · {humanize(payment?.status ?? order.paymentStatus)}</p>
                        <p className="text-xs text-muted-foreground">{payment?.method ?? order.paymentMethod}</p>
                      </>
                    )}
                  </div>
                </div>

                <div className="mt-4 grid gap-4 border-t border-border pt-4 md:grid-cols-2">
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Your items</h3>
                    <ul className="mt-2 space-y-2 text-sm">
                      {order.items.map((item: any, index: number) => (
                        <li key={`${item.productId}-${index}`} className="flex justify-between gap-3">
                          <span>
                            {item.quantity} × {item.name}{item.variantLabel ? ` · ${item.variantLabel}` : ""}
                            {item.legacyInventoryUntracked && <span className="ml-2 rounded-full bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-700">Legacy stock untracked</span>}
                          </span>
                          <span className="shrink-0">{Number(item.price).toLocaleString()} CFA</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Delivery address</h3>
                    <p className="mt-2 text-sm leading-6">{order.deliveryAddress?.street}, {order.deliveryAddress?.city}, {order.deliveryAddress?.region}, {order.deliveryAddress?.country}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {order.fulfillment.legacyReadOnly
                        ? "Payment and fulfillment remain in Novaorizon’s existing order flow."
                        : `Estimated delivery: ${order.fulfillment.estimateDays} day(s) · ${isCod ? `COD ${humanize(order.fulfillment.codStatus)}` : `Payment ${humanize(payment?.status ?? "pending")}`}`}
                    </p>
                    {order.fulfillment.status === "awaiting_seller_confirmation" && order.fulfillment.confirmationDeadline && <p className="mt-1 text-xs font-medium text-amber-700">Confirm by {new Date(order.fulfillment.confirmationDeadline).toLocaleString()}</p>}
                    {order.fulfillment.status === "delivery_failed" && <p className="mt-1 text-xs text-destructive">{isCod ? "Cash was not collected. Retry delivery or cancel this fulfillment." : "Delivery was not completed. Retry delivery."}</p>}
                  </div>
                </div>

                {order.fulfillment.statusNote && <p className="mt-3 text-sm text-muted-foreground">Note: {order.fulfillment.statusNote}</p>}
                {order.fulfillment.returnStatusNote && <p className="mt-2 text-sm text-muted-foreground">Return note: {order.fulfillment.returnStatusNote}</p>}

                <div className="mt-5 flex flex-wrap gap-2">
                  {action && (
                    <button disabled={busy} onClick={() => void update(order, action.next)} className="rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50">
                      {busy ? "Updating…" : action.label}
                    </button>
                  )}
                  {!order.fulfillment.legacyReadOnly && (order.fulfillment.returnStatus === "approved_for_return" || (order.fulfillment.returnStatus === "seller_refund_due" && !order.fulfillment.returnItemsVerifiedAt)) && (
                    <button disabled={busy} onClick={() => void verifyReturnedItems(order)} className="rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50">
                      {busy ? "Updating…" : "Verify returned items"}
                    </button>
                  )}
                  {!order.fulfillment.legacyReadOnly && isCod && order.fulfillment.returnStatus === "seller_refund_due" && order.fulfillment.returnItemsVerifiedAt && (
                    <button disabled={busy} onClick={() => void recordCashRefund(order)} className="rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50">
                      {busy ? "Updating…" : "Record COD refund"}
                    </button>
                  )}
                  {!order.fulfillment.legacyReadOnly && order.orderStatus !== "cancelled" && order.fulfillment.status === "out_for_delivery" && (
                    <button disabled={busy} onClick={() => void update(order, "delivery_failed")} className="rounded-lg border border-border px-4 py-2.5 text-sm font-medium hover:bg-muted disabled:opacity-50">
                      Delivery failed
                    </button>
                  )}
                  {isCod && !order.fulfillment.legacyReadOnly && order.orderStatus !== "cancelled" && ["awaiting_seller_confirmation", "accepted", "preparing", "ready_for_pickup", "delivery_failed"].includes(order.fulfillment.status) && (
                    <button disabled={busy} onClick={() => void update(order, "cancelled")} className="rounded-lg border border-destructive/30 px-4 py-2.5 text-sm font-medium text-destructive hover:bg-destructive/5 disabled:opacity-50">
                      Cancel this delivery
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
