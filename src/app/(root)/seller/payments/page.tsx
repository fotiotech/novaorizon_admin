"use client";

import { useEffect, useState, type FormEvent } from "react";
import toast from "react-hot-toast";
import { getSellerPayoutBatches, getSellerPayoutDetails, updateSellerPayoutDetails } from "@/lib/api/seller";
import StatePill from "@/components/seller/StatePill";

type Operator = "CM_MTNMOBILEMONEY" | "CM_ORANGEMONEY" | "CM_EUMM";
type PayoutDetails = { beneficiaryName: string; phone: string; operator: Operator };

const operators: Array<{ value: Operator; label: string }> = [
  { value: "CM_MTNMOBILEMONEY", label: "MTN Mobile Money" },
  { value: "CM_ORANGEMONEY", label: "Orange Money" },
  { value: "CM_EUMM", label: "Express Union Mobile Money" },
];
const inputClass = "w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15";

export default function SellerPaymentsPage() {
  const [details, setDetails] = useState<PayoutDetails>({ beneficiaryName: "", phone: "", operator: "CM_MTNMOBILEMONEY" });
  const [enabled, setEnabled] = useState(false);
  const [schedule, setSchedule] = useState("Weekly on Monday at 09:00 Africa/Douala");
  const [batches, setBatches] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([getSellerPayoutDetails(), getSellerPayoutBatches()])
      .then(([result, batchResult]) => {
        if (!active) return;
        setEnabled(result?.monetbilEnabled === true);
        setSchedule(result?.payoutSchedule ?? batchResult?.payoutSchedule ?? "Weekly on Monday at 09:00 Africa/Douala");
        setBatches(Array.isArray(batchResult?.batches) ? batchResult.batches : []);
        setDetails({
          beneficiaryName: result?.payoutDetails?.beneficiaryName ?? result?.legalName ?? "",
          phone: result?.payoutDetails?.phone ?? "",
          operator: result?.payoutDetails?.operator ?? "CM_MTNMOBILEMONEY",
        });
      })
      .catch(() => toast.error("Could not load payout settings."))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, []);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      const result = await updateSellerPayoutDetails(details);
      setDetails({
        beneficiaryName: result.payoutDetails.beneficiaryName,
        phone: result.payoutDetails.phone,
        operator: result.payoutDetails.operator,
      });
      setEnabled(result.monetbilEnabled === true);
      toast.success("Payout details saved.");
    } catch (error: any) {
      const fields = error?.response?.data?.fieldErrors;
      toast.error(error?.response?.data?.error || Object.values(fields ?? {}).flat().join(" ") || "Could not save payout details.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <p className="py-20 text-center text-sm text-muted-foreground">Loading payout settings…</p>;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">Store payments</p>
        <h1 className="mt-2 text-2xl font-semibold sm:text-3xl">Payout settings</h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          Save the store’s Mobile Money recipient details for future transfers. COD orders remain paid directly to your store by the customer.
        </p>
      </header>

      <div className={`rounded-xl border p-4 text-sm leading-6 ${enabled ? "border-emerald-500/30 bg-emerald-500/5" : "border-amber-500/30 bg-amber-500/5"}`}>
        <p className="font-semibold">{enabled ? "Monetbil disbursement is enabled" : "Monetbil disbursement is not configured"}</p>
        <p className="mt-1 text-muted-foreground">
          {enabled
            ? "Eligible paid online allocations are grouped and sent on the weekly schedule after the return window closes. COD orders are paid directly to your store by the customer."
            : "Saving these details does not move money. Transfers stay disabled until the platform has approved Monetbil payout credentials and enables disbursements."}
        </p>
        <p className="mt-2 text-xs text-muted-foreground">{schedule}. Each store allocation includes its delivery fee.</p>
      </div>

      <form onSubmit={save} className="space-y-5 rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-7">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block space-y-1.5">
            <span className="text-sm font-medium">Account holder name</span>
            <input className={inputClass} autoComplete="name" required maxLength={160} value={details.beneficiaryName} onChange={(event) => setDetails({ ...details, beneficiaryName: event.target.value })} />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium">Mobile Money phone number</span>
            <input className={inputClass} type="tel" inputMode="tel" autoComplete="tel" placeholder="+237 6XX XXX XXX" required value={details.phone} onChange={(event) => setDetails({ ...details, phone: event.target.value })} />
          </label>
          <label className="block space-y-1.5 sm:col-span-2">
            <span className="text-sm font-medium">Mobile Money operator</span>
            <select className={inputClass} value={details.operator} onChange={(event) => setDetails({ ...details, operator: event.target.value as Operator })}>
              {operators.map((operator) => <option key={operator.value} value={operator.value}>{operator.label}</option>)}
            </select>
          </label>
        </div>
        <p className="text-xs leading-5 text-muted-foreground">
          Check that the phone number belongs to this store. Monetbil’s published payout request sends funds to a phone number; these details are saved privately to the store account.
        </p>
        <button type="submit" disabled={saving} className="rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground disabled:opacity-50">
          {saving ? "Saving…" : "Save payout details"}
        </button>
      </form>

      <section className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold">Weekly payout history</h2>
          <p className="mt-1 text-sm text-muted-foreground">Each batch groups eligible paid orders for your store, including delivery fees.</p>
        </div>
        {batches.length === 0 ? (
          <p className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">No payout batches yet. Eligible orders appear after delivery and the return window.</p>
        ) : batches.map((batch) => (
          <article key={batch._id} className="rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary/30">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-semibold">Week of {batch.periodKey}</p>
                  <StatePill value={batch.status} />
                </div>
                <p className="mt-1 break-all font-mono text-[11px] text-muted-foreground">{batch.processingNumber}</p>
              </div>
              <p className="text-lg font-semibold tabular-nums">{Number(batch.amount ?? 0).toLocaleString()} CFA</p>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">{batch.allocations?.length ?? 0} order allocations · includes delivery</p>
            {batch.providerMessage && <p className="mt-2 rounded-lg bg-muted/50 px-3 py-2 text-sm text-muted-foreground">{batch.providerMessage}</p>}
          </article>
        ))}
      </section>
    </div>
  );
}
