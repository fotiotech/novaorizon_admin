"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import toast from "react-hot-toast";
import { createAdminSellerStore } from "@/lib/api/seller";

const inputClass = "w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15";

export default function CreateSellerStorePage() {
  const router = useRouter();
  const [businessName, setBusinessName] = useState("");
  const [saving, setSaving] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      const store = await createAdminSellerStore({ businessName });
      if (!store?._id) throw new Error("The store was created, but its details could not be loaded.");
      toast.success("Draft store created under your admin account.");
      router.replace(`/sellers/stores/${encodeURIComponent(store._id)}`);
    } catch (error: any) {
      toast.error(error?.response?.data?.error || error?.message || "Could not create this store.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <Link href="/sellers/stores" className="text-sm font-medium text-primary">← Seller stores</Link>
      <header>
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">Marketplace</p>
        <h1 className="mt-2 text-2xl font-semibold sm:text-3xl">Create a store</h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">Create a draft store owned by your admin account. You can manage it here, then complete its business and shipping details before it becomes active.</p>
      </header>
      <form onSubmit={submit} className="space-y-5 rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-7">
        <label className="block space-y-1.5">
          <span className="text-sm font-medium">Store name</span>
          <input className={inputClass} required minLength={2} maxLength={120} autoComplete="organization" value={businessName} onChange={(event) => setBusinessName(event.target.value)} />
        </label>
        <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 text-sm leading-6 text-muted-foreground">This store will be owned by the admin account you are signed in with.</div>
        <div className="flex flex-wrap gap-2 border-t border-border pt-4">
          <button type="submit" disabled={saving} className="rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50">{saving ? "Creating…" : "Create draft store"}</button>
          <Link href="/sellers/stores" className="rounded-xl border border-border px-5 py-2.5 text-sm font-medium hover:bg-muted">Cancel</Link>
        </div>
      </form>
    </div>
  );
}
