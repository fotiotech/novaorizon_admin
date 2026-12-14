"use client";

// app/channels/store/content/meta-tags/page.tsx
// Per-URL meta tags + sitemap controls (storefront reads /api/meta-tags/by-url).

import { useCallback, useEffect, useState } from "react";
import { Add, Close, Delete, Search, SearchOff } from "@mui/icons-material";
import { toast } from "react-hot-toast";
import {
  createMetaTag,
  deleteMetaTag,
  listMetaTags,
  toggleMetaTag,
  updateMetaTag,
  type ApiMetaTag,
  type MetaTagInput,
} from "@/lib/api/meta-tag";

const INPUT_CLASS =
  "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground transition placeholder:text-muted-foreground/70 focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/40";

const ROBOTS = [
  "index, follow",
  "noindex, follow",
  "index, nofollow",
  "noindex, nofollow",
];

const FREQUENCIES = ["always", "hourly", "daily", "weekly", "monthly", "yearly", "never"];

type FormState = {
  url: string;
  title: string;
  description: string;
  keywords: string;
  canonicalUrl: string;
  ogTitle: string;
  ogDescription: string;
  ogImage: string;
  robots: string;
  priority: string;
  changeFrequency: string;
  isActive: boolean;
};

const emptyForm: FormState = {
  url: "",
  title: "",
  description: "",
  keywords: "",
  canonicalUrl: "",
  ogTitle: "",
  ogDescription: "",
  ogImage: "",
  robots: ROBOTS[0],
  priority: "0.5",
  changeFrequency: "weekly",
  isActive: true,
};

function toForm(meta: ApiMetaTag): FormState {
  return {
    url: meta.url ?? "",
    title: meta.title ?? "",
    description: meta.description ?? "",
    keywords: (meta.keywords ?? []).join(", "),
    canonicalUrl: meta.canonicalUrl ?? "",
    ogTitle: meta.ogTitle ?? "",
    ogDescription: meta.ogDescription ?? "",
    ogImage: meta.ogImage ?? "",
    robots: meta.robots ?? ROBOTS[0],
    priority: String(meta.priority ?? 0.5),
    changeFrequency: meta.changeFrequency ?? "weekly",
    isActive: meta.isActive !== false,
  };
}

function toPayload(form: FormState): MetaTagInput {
  return {
    url: form.url.trim(),
    title: form.title.trim(),
    description: form.description.trim(),
    keywords: form.keywords
      .split(",")
      .map((keyword) => keyword.trim())
      .filter(Boolean),
    canonicalUrl: form.canonicalUrl.trim() || null,
    ogTitle: form.ogTitle.trim() || null,
    ogDescription: form.ogDescription.trim() || null,
    ogImage: form.ogImage.trim() || null,
    robots: form.robots,
    priority: Number(form.priority) || 0.5,
    changeFrequency: form.changeFrequency,
    isActive: form.isActive,
  };
}

export default function MetaTagsPage() {
  const [metaTags, setMetaTags] = useState<ApiMetaTag[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [saving, setSaving] = useState(false);
  const LIMIT = 20;
  const pages = Math.max(1, Math.ceil(total / LIMIT));

  const load = useCallback(async () => {
    setLoading(true);
    const result = await listMetaTags({ page, limit: LIMIT, search: query.trim() || undefined });
    if (!result.success) {
      toast.error(result.error ?? "Unable to load meta tags.");
      setMetaTags([]);
      setTotal(0);
    } else {
      setMetaTags(result.metaTags);
      setTotal(result.total);
    }
    setLoading(false);
  }, [page, query]);

  useEffect(() => {
    void load();
  }, [load]);

  const openCreate = () => {
    setEditingId(null);
    setForm(emptyForm);
    setFormOpen(true);
  };

  const openEdit = (meta: ApiMetaTag) => {
    setEditingId(meta._id);
    setForm(toForm(meta));
    setFormOpen(true);
  };

  const submit = async () => {
    if (!form.url.trim() || !form.title.trim() || !form.description.trim()) {
      toast.error("URL, title and description are required.");
      return;
    }
    setSaving(true);
    const payload = toPayload(form);
    const result = editingId
      ? await updateMetaTag(editingId, payload)
      : await createMetaTag(payload);
    setSaving(false);
    if (!result.success) {
      toast.error(result.error ?? "Unable to save the meta tag.");
      return;
    }
    toast.success(editingId ? "Meta tag updated." : "Meta tag created.");
    setFormOpen(false);
    void load();
  };

  const toggle = async (meta: ApiMetaTag) => {
    setBusy(meta._id);
    const result = await toggleMetaTag(meta._id);
    setBusy(null);
    if (!result.success) {
      toast.error(result.error ?? "Unable to toggle the meta tag.");
      return;
    }
    void load();
  };

  const remove = async (meta: ApiMetaTag) => {
    if (!window.confirm(`Delete the meta tag for ${meta.url}?`)) return;
    setBusy(meta._id);
    const result = await deleteMetaTag(meta._id);
    setBusy(null);
    if (!result.success) {
      toast.error(result.error ?? "Unable to delete the meta tag.");
      return;
    }
    toast.success("Meta tag deleted.");
    void load();
  };

  return (
    <div className="mx-auto w-full max-w-7xl">
      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            className={`${INPUT_CLASS} pl-9`}
            placeholder="Search by URL, title or description"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                setPage(1);
                void load();
              }
            }}
          />
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
        >
          <Add sx={{ fontSize: 16 }} />
          Add meta tag
        </button>
      </div>

      {loading ? (
        <div className="py-16 text-center text-sm text-muted-foreground">Loading meta tags…</div>
      ) : metaTags.length === 0 ? (
        <div className="flex flex-col items-center rounded-xl border border-border bg-card px-6 py-16 text-center">
          <SearchOff className="mb-3 h-6 w-6 text-muted-foreground" />
          <p className="text-sm font-medium text-foreground">No meta tags yet</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Add per-URL titles/descriptions and sitemap settings for better SEO.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-4 py-3">URL</th>
                <th className="px-4 py-3">Title</th>
                <th className="px-4 py-3">Robots</th>
                <th className="px-4 py-3">Sitemap</th>
                <th className="px-4 py-3">Active</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {metaTags.map((meta) => (
                <tr key={meta._id} className="border-b border-border/60 last:border-0 hover:bg-muted/30">
                  <td className="px-4 py-3 font-mono text-xs text-foreground">{meta.url}</td>
                  <td className="px-4 py-3">
                    <button type="button" className="text-left" onClick={() => openEdit(meta)}>
                      <span className="block font-medium text-foreground">{meta.title}</span>
                      <span className="block max-w-md truncate text-xs text-muted-foreground">{meta.description}</span>
                    </button>
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">{meta.robots ?? "index, follow"}</td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">
                    {meta.priority ?? 0.5} · {meta.changeFrequency ?? "weekly"}
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      disabled={busy === meta._id}
                      onClick={() => void toggle(meta)}
                      className={`rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset disabled:opacity-40 ${
                        meta.isActive !== false
                          ? "bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-400"
                          : "bg-muted text-muted-foreground ring-border"
                      }`}
                    >
                      {meta.isActive !== false ? "Active" : "Inactive"}
                    </button>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1.5">
                      <button
                        type="button"
                        className="rounded-md px-2 py-1 text-xs font-medium text-primary hover:bg-primary/10"
                        onClick={() => openEdit(meta)}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        disabled={busy === meta._id}
                        className="rounded-md p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive disabled:opacity-40"
                        aria-label="Delete meta tag"
                        onClick={() => void remove(meta)}
                      >
                        <Delete sx={{ fontSize: 16 }} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {pages > 1 && (
        <div className="mt-4 flex items-center justify-between text-sm text-muted-foreground">
          <span>
            Page {page} of {pages}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              className="rounded-md border border-border px-3 py-1.5 disabled:opacity-40"
              disabled={page <= 1}
              onClick={() => setPage((value) => Math.max(1, value - 1))}
            >
              Previous
            </button>
            <button
              type="button"
              className="rounded-md border border-border px-3 py-1.5 disabled:opacity-40"
              disabled={page >= pages}
              onClick={() => setPage((value) => value + 1)}
            >
              Next
            </button>
          </div>
        </div>
      )}

      {formOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Meta tag editor"
          onClick={() => setFormOpen(false)}
        >
          <div
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-border bg-card p-5 shadow-xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-foreground">
                {editingId ? "Edit meta tag" : "Add meta tag"}
              </h2>
              <button type="button" className="rounded-md p-1.5 hover:bg-muted" onClick={() => setFormOpen(false)} aria-label="Close">
                <Close className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="block text-xs font-medium text-muted-foreground sm:col-span-2">
                URL or path
                <input className={`${INPUT_CLASS} mt-1`} value={form.url} onChange={(event) => setForm({ ...form, url: event.target.value })} placeholder="/products/example" />
              </label>
              <label className="block text-xs font-medium text-muted-foreground sm:col-span-2">
                Title (max 60)
                <input className={`${INPUT_CLASS} mt-1`} maxLength={60} value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} />
              </label>
              <label className="block text-xs font-medium text-muted-foreground sm:col-span-2">
                Description (max 160)
                <textarea className={`${INPUT_CLASS} mt-1`} maxLength={160} rows={2} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} />
              </label>
              <label className="block text-xs font-medium text-muted-foreground sm:col-span-2">
                Keywords (comma separated)
                <input className={`${INPUT_CLASS} mt-1`} value={form.keywords} onChange={(event) => setForm({ ...form, keywords: event.target.value })} />
              </label>
              <label className="block text-xs font-medium text-muted-foreground">
                Canonical URL
                <input className={`${INPUT_CLASS} mt-1`} value={form.canonicalUrl} onChange={(event) => setForm({ ...form, canonicalUrl: event.target.value })} />
              </label>
              <label className="block text-xs font-medium text-muted-foreground">
                Robots
                <select className={`${INPUT_CLASS} mt-1`} value={form.robots} onChange={(event) => setForm({ ...form, robots: event.target.value })}>
                  {ROBOTS.map((robots) => (
                    <option key={robots} value={robots}>
                      {robots}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-xs font-medium text-muted-foreground">
                OG title
                <input className={`${INPUT_CLASS} mt-1`} maxLength={60} value={form.ogTitle} onChange={(event) => setForm({ ...form, ogTitle: event.target.value })} />
              </label>
              <label className="block text-xs font-medium text-muted-foreground">
                OG image URL
                <input className={`${INPUT_CLASS} mt-1`} value={form.ogImage} onChange={(event) => setForm({ ...form, ogImage: event.target.value })} />
              </label>
              <label className="block text-xs font-medium text-muted-foreground sm:col-span-2">
                OG description
                <textarea className={`${INPUT_CLASS} mt-1`} rows={2} maxLength={160} value={form.ogDescription} onChange={(event) => setForm({ ...form, ogDescription: event.target.value })} />
              </label>
              <label className="block text-xs font-medium text-muted-foreground">
                Sitemap priority (0–1)
                <input className={`${INPUT_CLASS} mt-1`} type="number" min={0} max={1} step="0.1" value={form.priority} onChange={(event) => setForm({ ...form, priority: event.target.value })} />
              </label>
              <label className="block text-xs font-medium text-muted-foreground">
                Change frequency
                <select className={`${INPUT_CLASS} mt-1`} value={form.changeFrequency} onChange={(event) => setForm({ ...form, changeFrequency: event.target.value })}>
                  {FREQUENCIES.map((frequency) => (
                    <option key={frequency} value={frequency}>
                      {frequency}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex items-center gap-2 text-sm sm:col-span-2">
                <input type="checkbox" checked={form.isActive} onChange={(event) => setForm({ ...form, isActive: event.target.checked })} />
                Active
              </label>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button type="button" className="rounded-lg border border-border px-3 py-2 text-sm hover:bg-muted" onClick={() => setFormOpen(false)}>
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                className="rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
                onClick={() => void submit()}
              >
                {saving ? "Saving…" : editingId ? "Save changes" : "Create meta tag"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
