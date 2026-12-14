"use client";

/**
 * Product translations editor.
 *
 * Products keep their canonical English content in the root fields; this page
 * edits the optional French overrides stored under `translations.fr` so the
 * storefront and the customer app can render localized product pages.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { Edit, Search, SearchOff, Translate } from "@mui/icons-material";
import { findProducts, updateProduct, type ApiProduct } from "@/lib/api/product";
import { toast } from "react-hot-toast";

interface FrenchDraft {
  name: string;
  shortDescription: string;
  description: string;
}

const EMPTY_DRAFT: FrenchDraft = {
  name: "",
  shortDescription: "",
  description: "",
};

function frenchDraft(product: ApiProduct): FrenchDraft {
  const fr = (product.translations as any)?.fr ?? {};
  return {
    name: String(fr.name ?? ""),
    shortDescription: String(fr.shortDescription ?? ""),
    description: String(fr.description ?? ""),
  };
}

function hasFrench(product: ApiProduct): boolean {
  const fr = (product.translations as any)?.fr;
  if (!fr || typeof fr !== "object") return false;
  return Object.values(fr).some(
    (value) => typeof value === "string" && value.trim().length > 0,
  );
}

export default function ProductTranslationsPage() {
  const [products, setProducts] = useState<ApiProduct[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<ApiProduct | null>(null);
  const [draft, setDraft] = useState<FrenchDraft>(EMPTY_DRAFT);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async (search: string) => {
    setLoading(true);
    setError(null);
    const result = await findProducts({ q: search, pageSize: 100 });
    setProducts(result.products ?? []);
    setError(result.error ?? null);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load("");
  }, [load]);

  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return products;
    return products.filter(
      (product) =>
        product.name?.toLowerCase().includes(term) ||
        String(product.sku ?? "").toLowerCase().includes(term),
    );
  }, [products, query]);

  const openEditor = (product: ApiProduct) => {
    setEditing(product);
    setDraft(frenchDraft(product));
  };

  const closeEditor = () => {
    setEditing(null);
    setDraft(EMPTY_DRAFT);
  };

  const save = async () => {
    if (!editing) return;
    setSaving(true);
    const fr: Record<string, string> = {};
    if (draft.name.trim()) fr.name = draft.name.trim();
    if (draft.shortDescription.trim())
      fr.shortDescription = draft.shortDescription.trim();
    if (draft.description.trim()) fr.description = draft.description.trim();

    const result = await updateProduct(editing._id, {
      status: editing.status,
      translations: { fr },
    });
    setSaving(false);
    if (!result.success) {
      toast.error(result.error || "Could not save the translation.");
      return;
    }
    toast.success("French translation saved.");
    setProducts((current) =>
      current.map((product) =>
        product._id === editing._id
          ? { ...product, translations: { ...(product.translations ?? {}), fr } }
          : product,
      ),
    );
    closeEditor();
  };

  return (
    <div className="mx-auto w-full max-w-6xl px-3 py-4">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold text-foreground">
            <Translate fontSize="small" />
            Product translations
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Add French names and descriptions for the storefront and customer
            app. English stays canonical.
          </p>
        </div>
        <label className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" fontSize="small" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search products…"
            className="w-full rounded-lg border border-input bg-background py-2 pl-9 pr-3 text-sm"
          />
        </label>
      </div>

      {error ? (
        <div className="mb-3 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          {error}
        </div>
      ) : null}

      <div className="overflow-hidden rounded-xl border border-border bg-card">
        {loading ? (
          <div className="p-6 text-sm text-muted-foreground">Loading products…</div>
        ) : visible.length === 0 ? (
          <div className="flex flex-col items-center gap-2 p-10 text-center">
            <SearchOff className="text-muted-foreground" />
            <p className="text-sm font-medium text-foreground">No products found</p>
            <p className="text-xs text-muted-foreground">
              Try a different search term.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {visible.map((product) => (
              <li
                key={product._id}
                className="flex items-center gap-3 px-3 py-3 sm:px-4"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-sm font-medium text-foreground">
                      {product.name || "Untitled product"}
                    </p>
                    {hasFrench(product) ? (
                      <span
                        className="inline-flex items-center rounded-full bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-blue-700 ring-1 ring-inset ring-blue-600/20 dark:bg-blue-500/10 dark:text-blue-400"
                        title="French translation available"
                      >
                        FR
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-0.5 truncate font-mono text-xs text-muted-foreground">
                    {product.sku || "—"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openEditor(product)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground transition hover:bg-muted"
                >
                  <Edit fontSize="small" />
                  Edit FR
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {editing ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-3 sm:items-center">
          <div className="w-full max-w-2xl rounded-2xl bg-card p-4 shadow-xl sm:p-6">
            <div className="mb-3 flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-foreground">
                  French translation
                </h2>
                <p className="mt-0.5 text-sm text-muted-foreground">
                  {editing.name}
                </p>
              </div>
              <button
                type="button"
                onClick={closeEditor}
                className="rounded-lg px-2 py-1 text-sm text-muted-foreground hover:bg-muted"
              >
                Close
              </button>
            </div>

            <div className="space-y-3">
              <label className="block">
                <span className="mb-1 block text-sm font-medium text-foreground">
                  Nom (FR)
                </span>
                <input
                  value={draft.name}
                  onChange={(event) =>
                    setDraft((current) => ({ ...current, name: event.target.value }))
                  }
                  className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
                  placeholder={editing.name}
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-sm font-medium text-foreground">
                  Description courte (FR)
                </span>
                <textarea
                  value={draft.shortDescription}
                  onChange={(event) =>
                    setDraft((current) => ({
                      ...current,
                      shortDescription: event.target.value,
                    }))
                  }
                  rows={3}
                  className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-sm font-medium text-foreground">
                  Description (FR)
                </span>
                <textarea
                  value={draft.description}
                  onChange={(event) =>
                    setDraft((current) => ({
                      ...current,
                      description: event.target.value,
                    }))
                  }
                  rows={8}
                  className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
                />
              </label>
            </div>

            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={closeEditor}
                className="rounded-lg border border-border bg-background px-4 py-2 text-sm font-medium text-foreground hover:bg-muted"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void save()}
                className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
              >
                {saving ? "Saving…" : "Save translation"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
