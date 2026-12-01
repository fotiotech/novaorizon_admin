"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { getCustomerDetail } from "@/lib/api/customer";

const money = (value: unknown) =>
  `${Number(value || 0).toLocaleString()} F`;

const date = (value: unknown) =>
  value ? new Date(String(value)).toLocaleString() : "—";

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <p className="mt-1 truncate text-sm font-semibold text-foreground">
        {value}
      </p>
    </div>
  );
}

function Section({
  title,
  children,
  empty,
}: {
  title: string;
  children: React.ReactNode;
  empty?: boolean;
}) {
  return (
    <section className="rounded-xl border border-border bg-card">
      <h2 className="border-b border-border px-4 py-3 text-sm font-semibold text-foreground">
        {title}
      </h2>
      <div className="p-4">
        {empty ? (
          <p className="text-sm text-muted-foreground">None on file.</p>
        ) : (
          children
        )}
      </div>
    </section>
  );
}

export default function CustomerDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const [customer, setCustomer] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getCustomerDetail(id)
      .then((res) => {
        if (!res.success) throw new Error(res.error || "Customer not found");
        setCustomer(res.customer);
      })
      .catch((err) => setError(err?.message || "Failed to load customer"))
      .finally(() => setLoading(false));
  }, [id]);

  const user = customer?.user ?? {};
  const billing = customer?.billingAddress ?? {};
  const name =
    [billing.firstName, billing.lastName].filter(Boolean).join(" ") ||
    user.name ||
    "Unnamed customer";
  const email = billing.email || user.email || "—";
  const phone = user.phone?.e164 || user.phone?.number || billing.phone || "—";
  const addresses = customer?.addresses ?? [];
  const paymentMethods = customer?.paymentMethods ?? [];
  const wishlist = user.wishlist ?? [];
  const cartItems = customer?.cart?.items ?? [];
  const orders = customer?.orders ?? [];

  const totalSpent = useMemo(
    () =>
      orders.reduce(
        (sum: number, order: any) => sum + (Number(order.total) || 0),
        0,
      ),
    [orders],
  );

  if (loading) {
    return <p className="text-sm text-muted-foreground">Loading customer…</p>;
  }

  if (error || !customer) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-destructive">{error || "Customer not found"}</p>
        <Link
          href="/customers/customers"
          className="text-sm text-primary hover:underline"
        >
          ← Back to customers
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-6xl space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Link
            href="/customers/customers"
            className="text-[13px] text-muted-foreground hover:underline"
          >
            ← Customers
          </Link>
          <h1 className="mt-1 truncate text-xl font-semibold text-foreground">
            {name}
          </h1>
          <p className="text-sm text-muted-foreground">{email}</p>
        </div>
        <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-medium capitalize text-primary">
          {user.role || "customer"} · {user.status || "unknown"}
        </span>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Orders" value={orders.length} />
        <Stat label="Total spent" value={money(totalSpent)} />
        <Stat label="Last login" value={date(user.lastLoginAt)} />
        <Stat label="Member since" value={date(user.createdAt || customer.createdAt)} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Contact & account">
          <dl className="grid grid-cols-[130px_1fr] gap-x-3 gap-y-2 text-sm">
            <dt className="text-muted-foreground">Email</dt>
            <dd className="truncate text-foreground">{email}</dd>
            <dt className="text-muted-foreground">Phone</dt>
            <dd className="text-foreground">{phone}</dd>
            <dt className="text-muted-foreground">Status</dt>
            <dd className="capitalize text-foreground">{user.status || "—"}</dd>
            <dt className="text-muted-foreground">Email verified</dt>
            <dd className="text-foreground">{user.isVerified ? "Yes" : "No"}</dd>
            <dt className="text-muted-foreground">Login count</dt>
            <dd className="text-foreground">{user.loginCount ?? 0}</dd>
            <dt className="text-muted-foreground">Marketing email</dt>
            <dd className="text-foreground">
              {user.preferences?.marketing?.email ? "Opted in" : "Opted out"}
            </dd>
          </dl>
        </Section>

        <Section title="Billing address">
          <p className="text-sm text-foreground">
            {[billing.firstName, billing.lastName].filter(Boolean).join(" ") ||
              "—"}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {[billing.street, billing.city, billing.state, billing.country]
              .filter(Boolean)
              .join(", ") || "—"}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {billing.phone || "—"}
          </p>
        </Section>
      </div>

      <Section title="Saved addresses" empty={addresses.length === 0}>
        <div className="grid gap-2 sm:grid-cols-2">
          {addresses.map((address: any) => (
            <div key={address._id} className="rounded-lg border border-border p-3">
              <p className="text-sm font-medium text-foreground">
                {address.label || "Address"}
                {address.isDefault ? " · Default" : ""}
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                {[address.street, address.city, address.state, address.postalCode, address.country]
                  .filter(Boolean)
                  .join(", ")}
              </p>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Payment methods" empty={paymentMethods.length === 0}>
        <div className="grid gap-2 sm:grid-cols-2">
          {paymentMethods.map((method: any) => (
            <div key={method._id} className="rounded-lg border border-border p-3">
              <p className="text-sm font-medium text-foreground">
                {method.methodType}
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                {method.methodType === "CreditCard"
                  ? `${method.details?.cardType || "Card"} •••• ${method.details?.last4 || ""}`
                  : method.methodType === "MobileMoney"
                    ? `${method.details?.provider || "Mobile money"} · ${method.details?.phoneNumber || ""}`
                    : method.details?.email || "PayPal"}
              </p>
            </div>
          ))}
        </div>
      </Section>

      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Wishlist" empty={wishlist.length === 0}>
          <ul className="space-y-2">
            {wishlist.map((entry: any, index: number) => {
              const product = entry.product;
              return (
                <li key={entry._id || index} className="flex items-center justify-between gap-3">
                  <span className="truncate text-sm text-foreground">
                    {product?.name || entry.sku || "Product"}
                  </span>
                  <span className="shrink-0 text-sm text-muted-foreground">
                    {money(product?.price ?? entry.priceAtAdd)}
                  </span>
                </li>
              );
            })}
          </ul>
        </Section>

        <Section title="Current cart" empty={cartItems.length === 0}>
          <ul className="space-y-2">
            {cartItems.map((item: any, index: number) => (
              <li key={item._id || index} className="flex items-center justify-between gap-3">
                <span className="min-w-0">
                  <span className="block truncate text-sm text-foreground">
                    {item.name || "Item"}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    Qty {item.quantity}
                  </span>
                </span>
                <span className="shrink-0 text-sm text-muted-foreground">
                  {money((Number(item.price) || 0) * (Number(item.quantity) || 1))}
                </span>
              </li>
            ))}
          </ul>
        </Section>
      </div>

      <Section title="Recent orders" empty={orders.length === 0}>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="pb-2 pr-4 font-medium">Order</th>
                <th className="pb-2 pr-4 font-medium">Date</th>
                <th className="pb-2 pr-4 font-medium">Total</th>
                <th className="pb-2 pr-4 font-medium">Payment</th>
                <th className="pb-2 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {orders.map((order: any) => (
                <tr key={order._id}>
                  <td className="py-2 pr-4 font-medium text-foreground">
                    {order.orderNumber}
                  </td>
                  <td className="py-2 pr-4 text-muted-foreground">
                    {date(order.createdAt)}
                  </td>
                  <td className="py-2 pr-4 text-foreground">{money(order.total)}</td>
                  <td className="py-2 pr-4 capitalize text-muted-foreground">
                    {order.paymentStatus}
                  </td>
                  <td className="py-2 capitalize text-muted-foreground">
                    {order.orderStatus}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
    </div>
  );
}
