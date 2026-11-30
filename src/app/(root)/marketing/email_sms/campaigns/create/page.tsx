"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  createCampaign,
  listTemplates,
  type ApiMessageTemplate,
} from "@/lib/api/campaign";

const labelCls = "block text-[13px] font-medium text-foreground mb-1.5";
const inputCls =
  "w-full rounded-lg border border-border bg-background px-3 py-2.5 text-[14px] text-foreground outline-none focus:border-primary";

export default function NewCampaignPage() {
  const router = useRouter();
  const [templates, setTemplates] = useState<ApiMessageTemplate[]>([]);
  const [form, setForm] = useState({
    name: "",
    subject: "",
    previewText: "",
    body: "",
    templateId: "",
    audienceStatus: "subscribed",
  });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    listTemplates({ channel: "email" })
      .then(setTemplates)
      .catch(() => setTemplates([]));
  }, []);

  const set = (key: keyof typeof form, value: string) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const pickTemplate = (id: string) => {
    const template = templates.find((t) => t._id === id);

    setForm((prev) => {
      if (!template) return { ...prev, templateId: id };

      return {
        ...prev,
        templateId: id,
        name: template.name || prev.name,
        subject: template.subject ?? "",
        previewText: template.previewText ?? "",
        body: template.body ?? "",
      };
    });
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!form.name.trim() || !form.subject.trim() || !form.body.trim()) {
      setError("Name, subject and body are required.");
      return;
    }

    setSaving(true);
    try {
      const campaign = await createCampaign({
        name: form.name.trim(),
        channel: "email",
        subject: form.subject.trim(),
        previewText: form.previewText.trim() || undefined,
        body: form.body,
        templateId: form.templateId || null,
        audience: { status: form.audienceStatus },
      });
      router.push(`/marketing/email_sms/campaigns/${campaign._id}`);
    } catch (err: any) {
      setError(err?.message ?? "Failed to create campaign");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="mx-auto max-w-3xl space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <Link
            href="/marketing/email_sms/campaigns"
            className="text-[13px] text-muted-foreground hover:underline"
          >
            ← Campaigns
          </Link>
          <h1 className="mt-1 text-lg font-semibold text-foreground">
            New email campaign
          </h1>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-primary px-4 py-2.5 text-[14px] font-medium text-primary-foreground transition hover:bg-primary/90 disabled:opacity-50"
        >
          {saving ? "Creating…" : "Create campaign"}
        </button>
      </div>

      {error && (
        <div className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </div>
      )}

      <div className="space-y-4 rounded-xl border border-border bg-card p-5">
        <div>
          <label className={labelCls}>Template (optional)</label>
          <select
            value={form.templateId}
            onChange={(e) => pickTemplate(e.target.value)}
            className={inputCls}
          >
            <option value="">Start from scratch</option>
            {templates.map((t) => (
              <option key={t._id} value={t._id}>
                {t.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className={labelCls}>Campaign name</label>
          <input
            value={form.name}
            onChange={(e) => set("name", e.target.value)}
            className={inputCls}
            placeholder="November product update"
          />
        </div>

        <div>
          <label className={labelCls}>Subject</label>
          <input
            value={form.subject}
            onChange={(e) => set("subject", e.target.value)}
            className={inputCls}
            placeholder="New arrivals are here"
          />
        </div>

        <div>
          <label className={labelCls}>Preview text (optional)</label>
          <input
            value={form.previewText}
            onChange={(e) => set("previewText", e.target.value)}
            className={inputCls}
          />
        </div>

        <div>
          <label className={labelCls}>Body</label>
          <textarea
            value={form.body}
            onChange={(e) => set("body", e.target.value)}
            rows={14}
            className={inputCls}
            placeholder="Hi {{firstName}}, ..."
          />
          <p className="mt-1.5 text-[12px] text-muted-foreground">
            Variables: <code>{"{{firstName}}"}</code>,{" "}
            <code>{"{{lastName}}"}</code>, <code>{"{{email}}"}</code>. Use{" "}
            <code>{"{{unsubscribeUrl}}"}</code> for the unsubscribe link.
          </p>
        </div>

        <div>
          <label className={labelCls}>Audience</label>
          <select
            value={form.audienceStatus}
            onChange={(e) => set("audienceStatus", e.target.value)}
            className={inputCls}
          >
            <option value="subscribed">Subscribed only</option>
            <option value="all">All subscribers</option>
            <option value="unsubscribed">Unsubscribed</option>
            <option value="bounced">Bounced</option>
          </select>
          <p className="mt-1.5 text-[12px] text-muted-foreground">
            The exact recipient count is shown on the campaign page before
            sending.
          </p>
        </div>
      </div>
    </form>
  );
}