"use client";

import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { getSellerReviewQueues, reviewSellerRequest } from "@/lib/api/seller";

export default function SellerRequestsPage() {
  const [requests, setRequests] = useState<any[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const queues = await getSellerReviewQueues();
    setRequests(queues["brand-requests"]);
  }, []);

  useEffect(() => {
    reload()
      .catch(() => toast.error("Could not load brand requests."))
      .finally(() => setLoading(false));
  }, [reload]);

  const review = async (request: any, status: "approved" | "rejected") => {
    const id = String(request._id);
    setBusyId(id);
    try {
      await reviewSellerRequest("brand-requests", id, status, notes[id] ?? "");
      toast.success(status === "approved" ? "Brand approved." : "Brand request rejected.");
      setNotes((current) => {
        const next = { ...current };
        delete next[id];
        return next;
      });
      await reload();
    } catch (error: any) {
      toast.error(error?.response?.data?.error || "Could not review this brand request.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">Marketplace</p>
        <h1 className="mt-2 text-2xl font-semibold sm:text-3xl">Brand requests</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Seller accounts activate when their store setup is complete. Review requests to add brands to the shared catalog here.
        </p>
      </header>

      {loading ? (
        <p className="py-16 text-center text-sm text-muted-foreground">Loading brand requests…</p>
      ) : requests.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card p-10 text-center text-sm text-muted-foreground">
          No pending brand requests.
        </div>
      ) : (
        <div className="space-y-4">
          {requests.map((request: any) => {
            const id = String(request._id);
            const seller = typeof request.sellerId === "object" ? request.sellerId : null;
            return (
              <article key={id} className="rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wide text-primary">Brand request</p>
                    <h2 className="mt-1 text-lg font-semibold">{request.brandName || "Untitled request"}</h2>
                    <p className="mt-1 text-sm text-muted-foreground">Submitted by {seller?.businessName || "Seller"}</p>
                  </div>
                  <span className="rounded-full bg-amber-500/10 px-3 py-1 text-xs font-medium text-amber-700 dark:text-amber-300">Pending</span>
                </div>

                <div className="mt-4 space-y-2 border-t border-border pt-4 text-sm">
                  <p><span className="text-muted-foreground">Website:</span> {request.website || "Not provided"}</p>
                  <p><span className="text-muted-foreground">Evidence:</span> {request.evidenceUrl || "Not provided"}</p>
                  {request.message && <p className="whitespace-pre-wrap">{request.message}</p>}
                </div>

                <label className="mt-4 block space-y-1.5">
                  <span className="text-xs font-medium text-muted-foreground">Review note (optional)</span>
                  <textarea
                    rows={2}
                    maxLength={1000}
                    value={notes[id] ?? ""}
                    onChange={(event) => setNotes((current) => ({ ...current, [id]: event.target.value }))}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
                    placeholder="Share a reason or next steps with the seller"
                  />
                </label>

                <div className="mt-4 flex flex-wrap justify-end gap-2">
                  <button
                    type="button"
                    disabled={busyId === id}
                    onClick={() => void review(request, "rejected")}
                    className="rounded-lg border border-border px-4 py-2 text-sm font-medium hover:bg-muted disabled:opacity-50"
                  >Reject</button>
                  <button
                    type="button"
                    disabled={busyId === id}
                    onClick={() => void review(request, "approved")}
                    className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
                  >{busyId === id ? "Saving…" : "Approve"}</button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
