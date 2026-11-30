"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { listCampaigns, type ApiCampaign } from "@/lib/api/campaign";

const STATUS_TONE: Record<string, string> = {
  draft: "bg-muted text-muted-foreground",
  scheduled: "bg-amber-500/10 text-amber-600",
  sending: "bg-blue-500/10 text-blue-600",
  paused: "bg-amber-500/10 text-amber-600",
  sent: "bg-emerald-500/10 text-emerald-600",
  failed: "bg-destructive/10 text-destructive",
  cancelled: "bg-muted text-muted-foreground",
};

export default function CampaignsPage() {
  const [campaigns, setCampaigns] = useState<ApiCampaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    listCampaigns({}, { limit: 100 })
      .then((res) => setCampaigns(res.data))
      .catch((err) => setError(err?.message ?? "Failed to load campaigns"))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-foreground">Campaigns</h1>
          <p className="text-[13px] text-muted-foreground">
            Create an email campaign, choose its audience, then send it in
            batches.
          </p>
        </div>
        <Link
          href="/marketing/email_sms/campaigns/create"
          className="rounded-lg bg-primary px-4 py-2.5 text-[14px] font-medium text-primary-foreground transition hover:bg-primary/90"
        >
          New campaign
        </Link>
      </div>

      {error && (
        <div className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-border bg-card">
        {loading ? (
          <p className="p-6 text-sm text-muted-foreground">Loading…</p>
        ) : campaigns.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-sm font-medium text-foreground">
              No campaigns yet
            </p>
            <p className="mt-1 text-[13px] text-muted-foreground">
              Create one to send your first email.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {campaigns.map((campaign) => (
              <li
                key={campaign._id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"
              >
                <div className="min-w-0">
                  <Link
                    href={`/marketing/email_sms/campaigns/${campaign._id}`}
                    className="truncate text-[14px] font-medium text-foreground hover:underline"
                  >
                    {campaign.name}
                  </Link>
                  <p className="mt-0.5 text-[12px] text-muted-foreground">
                    {campaign.channel} ·{" "}
                    {campaign.stats?.sent ?? 0} sent
                    {campaign.stats?.failed
                      ? ` · ${campaign.stats.failed} failed`
                      : ""}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span
                    className={`rounded-full px-2.5 py-1 text-[11px] font-medium capitalize ${
                      STATUS_TONE[campaign.status] ?? STATUS_TONE.draft
                    }`}
                  >
                    {campaign.status}
                  </span>
                  <Link
                    href={`/marketing/email_sms/campaigns/${campaign._id}`}
                    className="text-[13px] font-medium text-primary hover:underline"
                  >
                    Open
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
