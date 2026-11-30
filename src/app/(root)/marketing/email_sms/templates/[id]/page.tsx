"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  deleteTemplate,
  getTemplate,
  updateTemplate,
  type ApiMessageTemplate,
} from "@/lib/api/campaign";

const inputCls =
  "w-full rounded-lg border border-border bg-background px-3 py-2.5 text-[14px] text-foreground outline-none focus:border-primary";

export default function EditTemplatePage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const id = params.id;

  const [template, setTemplate] = useState<ApiMessageTemplate | null>(null);
  const [form, setForm] = useState({
    name: "",
    subject: "",
    previewText: "",
    body: "",
  });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getTemplate(id)
      .then((next) => {
        setTemplate(next);
        setForm({
          name: next.name,
          subject: next.subject ?? "",
          previewText: next.previewText ?? "",
          body: next.body,
        });
      })
      .catch((err) => setError(err?.message ?? "Failed to load template"));
  }, [id]);

  const set = (key: keyof typeof form, value: string) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await updateTemplate(id, {
        name: form.name.trim(),
        subject: form.subject.trim(),
        previewText: form.previewText.trim(),
        body: form.body,
      });
      router.push("/marketing/email_sms");
    } catch (err: any) {
      setError(err?.message ?? "Failed to save template");
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!template) return;
    if (!confirm(`Delete template "${template.name}"?`)) return;
    try {
      await deleteTemplate(id);
      router.push("/marketing/email_sms");
    } catch (err: any) {
      setError(err?.message ?? "Failed to delete template");
    }
  };

  if (!template && !error) {
    return <p className="text-sm text-muted-foreground">Loading…</p>;
  }

  return (
    <form onSubmit={save} className="mx-auto max-w-2xl space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <Link
            href="/marketing/email_sms"
            className="text-[13px] text-muted-foreground hover:underline"
          >
            ← Email marketing
          </Link>
          <h1 className="mt-1 text-lg font-semibold text-foreground">
            Edit template
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={remove}
            className="rounded-lg border border-destructive/30 px-3 py-2 text-[13px] font-medium text-destructive hover:bg-destructive/10"
          >
            Delete
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-primary px-4 py-2.5 text-[13px] font-medium text-primary-foreground disabled:opacity-50"
          >
            {saving ? "Saving…" : "Save"}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </div>
      )}

      <div className="space-y-4 rounded-xl border border-border bg-card p-5">
        <div>
          <label className="mb-1.5 block text-[13px] font-medium text-foreground">
            Template name
          </label>
          <input
            value={form.name}
            onChange={(e) => set("name", e.target.value)}
            className={inputCls}
          />
        </div>
        <div>
          <label className="mb-1.5 block text-[13px] font-medium text-foreground">
            Subject
          </label>
          <input
            value={form.subject}
            onChange={(e) => set("subject", e.target.value)}
            className={inputCls}
          />
        </div>
        <div>
          <label className="mb-1.5 block text-[13px] font-medium text-foreground">
            Preview text
          </label>
          <input
            value={form.previewText}
            onChange={(e) => set("previewText", e.target.value)}
            className={inputCls}
          />
        </div>
        <div>
          <label className="mb-1.5 block text-[13px] font-medium text-foreground">
            Body
          </label>
          <textarea
            value={form.body}
            onChange={(e) => set("body", e.target.value)}
            rows={16}
            className={inputCls}
          />
        </div>
      </div>
    </form>
  );
}
