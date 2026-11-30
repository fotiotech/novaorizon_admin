"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  getCampaign,
  listCampaignLogs,
  pauseCampaign,
  previewAudience,
  sendCampaignBatch,
  startCampaignSend,
  type ApiCampaign,
  type ApiCampaignLog,
} from "@/lib/api/campaign";

const STATUS_TONE: Record<string, string> = {
  draft: "bg-muted text-muted-foreground",
  scheduled: "bg-amber-500/10 text-amber-600",
  sending: "bg-blue-500/10 text-blue-600",
  paused: "bg-amber-500/10 text-amber-600",
  sent: "bg-emerald-500/10 text-emerald-600",
  failed: "bg-destructive/10 text-destructive",
  cancelled: "bg-muted text-muted-foreground",
};

export default function CampaignDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;

  const [campaign, setCampaign] = useState<ApiCampaign | null>(null);
  const [audience, setAudience] = useState(0);
  const [logs, setLogs] = useState<ApiCampaignLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const stopRef = useRef(false);

  const refresh = useCallback(async () => {
    const [nextCampaign, nextAudience, nextLogs] = await Promise.all([
      getCampaign(id),
      previewAudience(id).catch(() => ({ count: 0 })),
      listCampaignLogs(id, { limit: 100 }).catch(() => ({ data: [] })),
    ]);
    setCampaign(nextCampaign);
    setAudience(nextAudience.count);
    setLogs(nextLogs.data);
  }, [id]);

  useEffect(() => {
    refresh()
      .catch((err) => setError(err?.message ?? "Failed to load campaign"))
      .finally(() => setLoading(false));
  }, [refresh]);

  const run = async () => {
    setError(null);
    setSending(true);
    stopRef.current = false;

    try {
      // Resume paused/sending campaigns without resetting progress.
      if (
        campaign &&
        campaign.status !== "sending" &&
        campaign.status !== "paused"
      ) {
        await startCampaignSend(id);
      }

      let done = false;

      while (!done && !stopRef.current) {
        const batch = await sendCampaignBatch(id);
        done = batch.done;
        await refresh();
      }

      if (stopRef.current) {
        await pauseCampaign(id);
        await refresh();
      }
    } catch (err: any) {
      setError(err?.message ?? "Sending failed");
    } finally {
      setSending(false);
    }
  };

  const pause = async () => {
    stopRef.current = true;
    await pauseCampaign(id).catch(() => undefined);
    await refresh();
  };

  if (loading) {
    return <p className="text-sm text-muted-foreground">Loading…</p>;
  }

  if (!campaign) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-destructive">{error ?? "Campaign not found"}</p>
        <Link
          href="/marketing/email_sms/campaigns"
          className="text-[13px] text-primary hover:underline"
        >
          Back to campaigns
        </Link>
      </div>
    );
  }

  const canStart =
    campaign.status !== "sending" &&
    campaign.status !== "sent" &&
    Boolean(campaign.body?.trim());

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link
            href="/marketing/email_sms/campaigns"
            className="text-[13px] text-muted-foreground hover:underline"
          >
            ← Campaigns
          </Link>
          <h1 className="mt-1 text-lg font-semibold text-foreground">
            {campaign.name}
          </h1>
          <p className="mt-0.5 text-[13px] text-muted-foreground">
            {campaign.channel} · {audience} recipient
            {audience === 1 ? "" : "s"}
          </p>
        </div>
        <span
          className={`rounded-full px-2.5 py-1 text-[11px] font-medium capitalize ${
            STATUS_TONE[campaign.status] ?? STATUS_TONE.draft
          }`}
        >
          {campaign.status}
        </span>
      </div>

      {error && (
        <div className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-4">
        {[
          ["Total", campaign.stats?.total ?? 0],
          ["Sent", campaign.stats?.sent ?? 0],
          ["Failed", campaign.stats?.failed ?? 0],
          ["Remaining", campaign.stats?.queued ?? 0],
        ].map(([label, value]) => (
          <div
            key={String(label)}
            className="rounded-xl border border-border bg-card p-4"
          >
            <p className="text-[12px] text-muted-foreground">{label}</p>
            <p className="mt-1 text-xl font-semibold text-foreground">
              {value}
            </p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        {canStart && (
          <button
            type="button"
            onClick={run}
            disabled={sending || audience === 0}
            className="rounded-lg bg-primary px-4 py-2.5 text-[14px] font-medium text-primary-foreground transition hover:bg-primary/90 disabled:opacity-50"
          >
            {sending
              ? "Sending…"
              : campaign.status === "paused"
                ? "Resume sending"
                : "Start sending"}
          </button>
        )}

        {campaign.status === "sending" && (
          <>
            <button
              type="button"
              onClick={run}
              disabled={sending}
              className="rounded-lg bg-primary px-4 py-2.5 text-[14px] font-medium text-primary-foreground transition hover:bg-primary/90 disabled:opacity-50"
            >
              {sending ? "Sending…" : "Continue sending"}
            </button>
            <button
              type="button"
              onClick={pause}
              disabled={!sending}
              className="rounded-lg border border-border bg-background px-4 py-2.5 text-[14px] font-medium text-foreground transition hover:bg-muted disabled:opacity-50"
            >
              Pause
            </button>
          </>
        )}
      </div>

      <div className="rounded-xl border border-border bg-card p-5">
        <h2 className="text-sm font-semibold text-foreground">Message</h2>
        <p className="mt-1 text-[13px] font-medium text-foreground">
          {campaign.subject || "(no subject)"}
        </p>
        <pre className="mt-3 max-h-72 overflow-auto whitespace-pre-wrap rounded-lg bg-muted p-3 text-[12px] text-foreground">
          {campaign.body || ""}
        </pre>
      </div>

      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="flex items-center justify-between border-b border-border px-5 py-3">
          <h2 className="text-sm font-semibold text-foreground">
            Recent recipients
          </h2>
          <button
            type="button"
            onClick={() => refresh()}
            className="text-[12px] text-primary hover:underline"
          >
            Refresh
          </button>
        </div>
        {logs.length === 0 ? (
          <p className="p-5 text-sm text-muted-foreground">No sends yet.</p>
        ) : (
          <div className="max-h-80 overflow-auto">
            <table className="w-full text-left text-[12px]">
              <thead className="bg-muted/60 text-muted-foreground">
                <tr>
                  <th className="px-4 py-2 font-medium">Recipient</th>
                  <th className="px-4 py-2 font-medium">Status</th>
                  <th className="px-4 py-2 font-medium">Error</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {logs.map((log) => (
                  <tr key={log._id}>
                    <td className="px-4 py-2">{log.recipient}</td>
                    <td className="px-4 py-2 capitalize">{log.status}</td>
                    <td className="px-4 py-2 text-muted-foreground">
                      {log.error ?? ""}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}