// app/catalog/products/page.tsx
"use client";

import { useState, useEffect, useCallback, useRef, memo, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  findProducts,
  deleteProduct,
  recreateProduct,
  getProductFilterCategories,
  updateProductCategory,
  updateProductStatus,
  updateProductQuantity,
} from "@/lib/api/product";
import { listCategories } from "@/lib/api/category";
import { getProductDraft, deleteProductDraft } from "@/lib/api/product-draft";
import {
  getOrCreateNewProductDraftKey,
  clearNewProductDraftKey,
} from "@/app/lib/products/draftKeys";
import {
  Delete,
  FilterList,
  Edit,
  Autorenew,
  Category as CategoryIcon,
  EditNote,
  Search,
  Close,
  Add,
  SearchOff,
  Inventory2,
  Inventory,
  ToggleOn,
  Insights,
} from "@mui/icons-material";
import { useDebouncedCallback } from "use-debounce";
import { ConfirmDialog } from "@/components/ux/ConfirmDialog";
import { BottomSheet } from "@/components/ux/BottomSheet";
import { PopoverMenu } from "@/components/ux/PopoverMenu";
import { toast } from "react-hot-toast";
import { useAuth } from "@/hooks/useAuth";
import SellerCatalogContent from "@/components/seller/SellerCatalogContent";
import { useSellerStoreWorkspace } from "@/hooks/useSellerStoreWorkspace";

interface Product {
  _id: string;
  name: string;
  sku: string;
  slug: string;
  categoryId: { _id: string; name: string } | string | null;
  brand: { _id: string; name: string } | string | null;
  quantity: number;
  lowStockThreshold: number;
  listPrice: number;
  price: number;
  hasVariants?: boolean;
  images: string[];
  tags: string[];
  status: "draft" | "active" | "inactive" | string | { value?: string } | null;
  createdAt: string;
  isFeatured?: boolean;
  isBestseller?: boolean;
  bestsellerRank?: number;
  isTrending?: boolean;
  trendingRank?: number;
  newArrival?: boolean;
  metricsUpdatedAt?: string;
  ratingAverage?: number;
  ratingCount?: number;
  stats?: {
    views?: number;
    cartAdds?: number;
    purchases?: number;
    likes?: number;
    shares?: number;
    revenue?: number;
    wishlistCount?: number;
    lastEventAt?: string;
  };
}

interface FilterOptions {
  search: string;
  categoryId: string;
  status: string;
}

interface CategoryOption {
  id: string;
  name: string;
}

interface DraftSummary {
  name?: string;
  updatedAt?: string;
}

const ITEMS_PER_PAGE = 10;

const inputClass =
  "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground transition placeholder:text-muted-foreground/70 focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/40";

/* ------------------------------------------------------------------ */
/* Module-scope helpers                                                */
/* ------------------------------------------------------------------ */
const stockStyles: Record<string, string> = {
  "in stock":
    "bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-400 dark:ring-emerald-500/20",
  "low stock":
    "bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-400 dark:ring-amber-500/20",
  "out of stock":
    "bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-500/10 dark:text-rose-400 dark:ring-rose-500/20",
};

const statusStyles: Record<string, string> = {
  active:
    "bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-400 dark:ring-emerald-500/20",
  inactive:
    "bg-slate-100 text-slate-600 ring-slate-500/20 dark:bg-slate-500/10 dark:text-slate-400 dark:ring-slate-500/20",
  draft:
    "bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-400 dark:ring-amber-500/20",
};

function getStockBadge(product: Product) {
  const qty = product.quantity || 0;
  const threshold = product.lowStockThreshold || 5;
  if (qty === 0) return { label: "Out of stock", key: "out of stock" };
  if (qty <= threshold) return { label: "Low stock", key: "low stock" };
  return { label: "In stock", key: "in stock" };
}

const StockBadge = memo(function StockBadge({ product }: { product: Product }) {
  const { label, key } = getStockBadge(product);
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${stockStyles[key]}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />
      {label}
    </span>
  );
});

const StatusBadge = memo(function StatusBadge({
  status,
}: {
  status: Product["status"];
}) {
  const raw =
    typeof status === "string"
      ? status
      : status == null
        ? ""
        : typeof status === "object" && "value" in (status as any)
          ? String((status as any).value ?? "")
          : Array.isArray(status)
            ? String(status[0] ?? "")
            : String(status);

  const key = (raw || "draft").trim().toLowerCase();
  const label = key.charAt(0).toUpperCase() + key.slice(1);
  const cls = statusStyles[key] ?? statusStyles.draft;
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${cls}`}
    >
      {label}
    </span>
  );
});

function hasFrenchTranslation(product: Product): boolean {
  const fr = (product as any).translations?.fr;
  if (!fr || typeof fr !== "object") return false;
  return Object.values(fr).some(
    (value) => typeof value === "string" && value.trim().length > 0,
  );
}

const FrenchBadge = memo(function FrenchBadge() {
  return (
    <span
      className="inline-flex items-center rounded-full bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-blue-700 ring-1 ring-inset ring-blue-600/20 dark:bg-blue-500/10 dark:text-blue-400"
      title="French translation available"
    >
      FR
    </span>
  );
});

const StatItem = memo(function StatItem({
  label,
  value,
  dotClass,
}: {
  label: string;
  value: number;
  dotClass?: string;
}) {
  return (
    <div className="flex items-center gap-1.5">
      {dotClass && <span className={`h-2 w-2 rounded-full ${dotClass}`} />}
      <span className="text-muted-foreground">{label}</span>
      <span className="font-semibold tabular-nums text-foreground">
        {value}
      </span>
    </div>
  );
});

function getCategoryName(cat: Product["categoryId"]): string {
  if (!cat) return "Uncategorized";
  if (typeof cat === "string") return cat;
  return cat.name || "Uncategorized";
}

function getStatusKey(status: Product["status"]): string {
  const raw =
    typeof status === "string"
      ? status
      : status == null
        ? ""
        : typeof status === "object" && "value" in (status as any)
          ? String((status as any).value ?? "")
          : Array.isArray(status)
            ? String(status[0] ?? "")
            : String(status);
  return (raw || "draft").trim().toLowerCase();
}

const EmptyState = memo(function EmptyState({
  hasActiveFilters,
  onClearFilters,
}: {
  hasActiveFilters: boolean;
  onClearFilters: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center px-5 py-16 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-muted">
        {hasActiveFilters ? (
          <SearchOff className="text-muted-foreground" />
        ) : (
          <Inventory2 className="text-muted-foreground" />
        )}
      </div>
      <p className="text-sm font-medium text-foreground">
        {hasActiveFilters
          ? "No products match your filters"
          : "No products yet"}
      </p>
      <p className="mt-1 text-xs text-muted-foreground">
        {hasActiveFilters
          ? "Try adjusting or clearing your filters."
          : "Add your first product to get started."}
      </p>
      <div className="mt-4">
        {hasActiveFilters ? (
          <button
            onClick={onClearFilters}
            className="rounded-lg bg-muted px-3 py-1.5 text-xs font-medium text-foreground transition hover:bg-muted/80"
          >
            Clear filters
          </button>
        ) : (
          <Link
            href="/catalog/products/new"
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground transition hover:bg-primary/90"
          >
            <Add fontSize="small" />
            New product
          </Link>
        )}
      </div>
    </div>
  );
});

function AdminProductsPage() {
  const router = useRouter();

  const [products, setProducts] = useState<Product[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [page, setPage] = useState(1);

  const [filters, setFilters] = useState<FilterOptions>({
    search: "",
    categoryId: "",
    status: "",
  });
  const [searchInput, setSearchInput] = useState("");

  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [allCategories, setAllCategories] = useState<CategoryOption[]>([]);

  const [draftSummary, setDraftSummary] = useState<DraftSummary | null>(null);
  const [isDiscardingDraft, setIsDiscardingDraft] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const [recreateTarget, setRecreateTarget] = useState<Product | null>(null);
  const [isRecreating, setIsRecreating] = useState(false);

  const [categoryTarget, setCategoryTarget] = useState<Product | null>(null);
  const [newCategoryId, setNewCategoryId] = useState("");
  const [isSavingCategory, setIsSavingCategory] = useState(false);

  const [statusTarget, setStatusTarget] = useState<Product | null>(null);
  const [newStatus, setNewStatus] = useState<"active" | "inactive">("active");
  const [isSavingStatus, setIsSavingStatus] = useState(false);

  const [quantityTarget, setQuantityTarget] = useState<Product | null>(null);
  const [statsTarget, setStatsTarget] = useState<Product | null>(null);
  const [newQuantity, setNewQuantity] = useState<string>("");
  const [isSavingQuantity, setIsSavingQuantity] = useState(false);

  const [isMobileFiltersOpen, setIsMobileFiltersOpen] = useState(false);
  /* Mobile search input — visible above Filters / New product row */
  const [mobileSearch, setMobileSearch] = useState("");

  const requestIdRef = useRef(0);

  const totalPages = Math.max(1, Math.ceil(total / ITEMS_PER_PAGE));

  useEffect(() => {
    (async () => {
      try {
        const [filterRows, allRows] = await Promise.all([
          getProductFilterCategories(),
          listCategories(),
        ]);
        setCategories(filterRows);
        setAllCategories(
          (allRows as any[]).map((c) => ({
            id: (c._id ?? c.id).toString(),
            name: c.name,
          })),
        );
      } catch (e) {
        console.error("Failed to load categories", e);
      }
    })();
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const draftKey = getOrCreateNewProductDraftKey();
        const draft = await getProductDraft(draftKey);
        if (
          draft?.data &&
          typeof draft.data === "object" &&
          Object.keys(draft.data).length > 0
        ) {
          setDraftSummary({
            name:
              typeof draft.data.name === "string" ? draft.data.name : undefined,
            updatedAt: draft.updatedAt ? String(draft.updatedAt) : undefined,
          });
        } else {
          setDraftSummary(null);
        }
      } catch (err) {
        console.error("Failed to load draft summary:", err);
      }
    })();
  }, []);

  const fetchProducts = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    setLoading(true);
    setError(null);
    try {
      const res = await findProducts({
        q: filters.search,
        categoryId: filters.categoryId || undefined,
        status: (filters.status as any) || undefined,
        page,
        pageSize: ITEMS_PER_PAGE,
        sort: "createdAt",
        sortDir: "desc",
      });

      if (requestId !== requestIdRef.current) return;

      if (res.error) {
        setError(res.error);
        setProducts([]);
        setTotal(0);
        return;
      }

      setProducts((res.products as Product[]) ?? []);
      setTotal(res.total ?? 0);
    } catch (err) {
      if (requestId !== requestIdRef.current) return;
      console.error("Error fetching products:", err);
      setError("Failed to load products.");
      setProducts([]);
      setTotal(0);
    } finally {
      if (requestId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [filters, page]);

  useEffect(() => {
    void fetchProducts();
  }, [fetchProducts]);

  /* ------------------------------------------------------------------ */
  /* Draft banner                                                        */
  /* ------------------------------------------------------------------ */
  const handleContinueDraft = () => {
    router.push("/catalog/products/new");
  };

  const handleDiscardDraft = async () => {
    setIsDiscardingDraft(true);
    const toastId = toast.loading("Discarding draft...");
    try {
      const draftKey = getOrCreateNewProductDraftKey();
      await deleteProductDraft(draftKey);
      clearNewProductDraftKey();
      setDraftSummary(null);
      toast.success("Draft discarded", { id: toastId });
    } catch {
      toast.error("Failed to discard draft", { id: toastId });
    } finally {
      setIsDiscardingDraft(false);
    }
  };

  /* ------------------------------------------------------------------ */
  /* Delete                                                              */
  /* ------------------------------------------------------------------ */
  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    const toastId = toast.loading("Deleting product...");
    try {
      const result = await deleteProduct(deleteTarget._id);
      if (result.success) {
        toast.success(`"${deleteTarget.name}" deleted`, { id: toastId });
        await fetchProducts();
      } else {
        toast.error(result.error || "Failed to delete product", {
          id: toastId,
        });
      }
    } catch (err) {
      console.error("Delete error:", err);
      toast.error("An error occurred while deleting the product.", {
        id: toastId,
      });
    } finally {
      setIsDeleting(false);
      setIsDeleteOpen(false);
      setDeleteTarget(null);
    }
  };

  /* ------------------------------------------------------------------ */
  /* Recreate                                                            */
  /* ------------------------------------------------------------------ */
  const confirmRecreate = async () => {
    if (!recreateTarget) return;
    setIsRecreating(true);
    const toastId = toast.loading("Staging draft...");
    try {
      const draftKey = getOrCreateNewProductDraftKey();
      const result = await recreateProduct(recreateTarget._id, draftKey);
      if (result.success) {
        toast.success(
          `"${recreateTarget.name}" staged. Review and save on the next page — the original will be removed then.`,
          { id: toastId, duration: 5000 },
        );
        setRecreateTarget(null);
        router.push("/catalog/products/new");
      } else {
        toast.error(result.error || "Failed to recreate product", {
          id: toastId,
        });
      }
    } catch (err) {
      console.error("Recreate error:", err);
      toast.error("An error occurred while recreating the product.", {
        id: toastId,
      });
    } finally {
      setIsRecreating(false);
    }
  };

  /* ------------------------------------------------------------------ */
  /* Edit Category                                                       */
  /* ------------------------------------------------------------------ */
  const openCategoryEditor = (product: Product) => {
    setCategoryTarget(product);
    const currentId =
      typeof product.categoryId === "string"
        ? product.categoryId
        : (product.categoryId?._id ?? "");
    setNewCategoryId(currentId);
  };

  const confirmCategoryChange = async () => {
    if (!categoryTarget) return;
    if (!newCategoryId) {
      toast.error("Please select a category");
      return;
    }
    setIsSavingCategory(true);
    const toastId = toast.loading("Updating category...");
    try {
      const result = await updateProductCategory(
        categoryTarget._id,
        newCategoryId,
      );
      if (result.success) {
        toast.success("Category updated", { id: toastId });
        await fetchProducts();
        setCategoryTarget(null);
      } else {
        toast.error(result.error || "Failed to update category", {
          id: toastId,
        });
      }
    } catch (err: any) {
      console.error("Category update error:", err);
      toast.error(err?.message || "An error occurred", { id: toastId });
    } finally {
      setIsSavingCategory(false);
    }
  };

  /* ------------------------------------------------------------------ */
  /* Edit Status                                                         */
  /* ------------------------------------------------------------------ */
  const openStatusEditor = (product: Product) => {
    setStatusTarget(product);
    setNewStatus(product.status === "inactive" ? "inactive" : "active");
  };

  const confirmStatusChange = async () => {
    if (!statusTarget) return;
    setIsSavingStatus(true);
    const toastId = toast.loading("Updating status...");
    try {
      const result = await updateProductStatus(statusTarget._id, newStatus);
      if (result.success) {
        toast.success(`Status set to ${newStatus}`, { id: toastId });
        await fetchProducts();
        setStatusTarget(null);
      } else {
        toast.error(result.error || "Failed to update status", {
          id: toastId,
        });
      }
    } catch (err: any) {
      console.error("Status update error:", err);
      toast.error(err?.message || "An error occurred", { id: toastId });
    } finally {
      setIsSavingStatus(false);
    }
  };

  /* ------------------------------------------------------------------ */
  /* Edit Quantity                                                       */
  /* ------------------------------------------------------------------ */
  const openQuantityEditor = (product: Product) => {
    if (product.hasVariants) {
      toast.error(
        "This product has variants. Update variant stock from Inventory.",
      );
      return;
    }
    setQuantityTarget(product);
    setNewQuantity(String(product.quantity ?? 0));
  };

  const confirmQuantityChange = async () => {
    if (!quantityTarget) return;

    const parsed = Number(newQuantity);
    if (
      newQuantity.trim() === "" ||
      !Number.isFinite(parsed) ||
      parsed < 0 ||
      !Number.isInteger(parsed)
    ) {
      toast.error("Enter a non-negative whole number");
      return;
    }

    setIsSavingQuantity(true);
    const toastId = toast.loading("Updating quantity...");
    try {
      const result = await updateProductQuantity(quantityTarget._id, parsed);
      if (result.success) {
        toast.success(`Quantity set to ${parsed}`, { id: toastId });
        await fetchProducts();
        setQuantityTarget(null);
      } else {
        toast.error(result.error || "Failed to update quantity", {
          id: toastId,
        });
      }
    } catch (err: any) {
      console.error("Quantity update error:", err);
      toast.error(err?.message || "An error occurred", { id: toastId });
    } finally {
      setIsSavingQuantity(false);
    }
  };

  /* ------------------------------------------------------------------ */
  /* Filters                                                             */
  /* ------------------------------------------------------------------ */
  const applyFilters = useCallback((patch: Partial<FilterOptions>) => {
    setPage(1);
    setFilters((prev) => ({ ...prev, ...patch }));
  }, []);

  const debouncedSearch = useDebouncedCallback((value: string) => {
    applyFilters({ search: value });
  }, 400);

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchInput(e.target.value);
    debouncedSearch(e.target.value);
  };

  /* Debounce the mobile search input into the same filter pipeline */
  const debouncedMobileSearch = useDebouncedCallback((value: string) => {
    applyFilters({ search: value });
  }, 400);

  const handleMobileSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setMobileSearch(e.target.value);
    debouncedMobileSearch(e.target.value);
  };

  /* Keep the two search inputs in sync when filters change externally
     (e.g. clear filters, sheet edits) */
  useEffect(() => {
    setSearchInput(filters.search);
    setMobileSearch(filters.search);
  }, [filters.search]);

  const handleSelectChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const { name, value } = e.target;
    applyFilters({ [name]: value } as Partial<FilterOptions>);
  };

  const handleClearFilters = () => {
    setSearchInput("");
    setMobileSearch("");
    debouncedSearch.cancel();
    debouncedMobileSearch.cancel();
    setPage(1);
    setFilters({ search: "", categoryId: "", status: "" });
  };

  const goToPage = (p: number) => {
    if (p >= 1 && p <= totalPages) setPage(p);
  };

  const hasActiveFilters =
    !!filters.search || !!filters.categoryId || !!filters.status;

  const activeFilterCount =
    (filters.search ? 1 : 0) +
    (filters.categoryId ? 1 : 0) +
    (filters.status ? 1 : 0);

  /* Derived statistics from the currently loaded page */
  const stats = useMemo(() => {
    const counts = { active: 0, inactive: 0, draft: 0 };
    for (const p of products) {
      const key = getStatusKey(p.status) as keyof typeof counts;
      if (key in counts) counts[key]++;
    }
    return counts;
  }, [products]);

  const buildActionItems = (product: Product) => [
    {
      key: "edit",
      label: "Edit product",
      icon: <Edit fontSize="small" />,
      href: `/catalog/products/edit/${product._id}`,
    },
    {
      key: "recreate",
      label: "Recreate as draft",
      icon: <Autorenew fontSize="small" />,
      onClick: () => setRecreateTarget(product),
    },
    {
      key: "category",
      label: "Edit category",
      icon: <CategoryIcon fontSize="small" />,
      onClick: () => openCategoryEditor(product),
    },
    {
      key: "status",
      label: "Change status",
      icon: <ToggleOn fontSize="small" />,
      onClick: () => openStatusEditor(product),
    },
    {
      key: "quantity",
      label: "Update quantity",
      icon: <Inventory fontSize="small" />,
      onClick: () => openQuantityEditor(product),
    },
    {
      key: "stats",
      label: "View stats",
      icon: <Insights fontSize="small" />,
      onClick: () => setStatsTarget(product),
    },
    {
      key: "delete",
      label: "Delete",
      icon: <Delete fontSize="small" />,
      danger: true,
      onClick: () => {
        setDeleteTarget(product);
        setIsDeleteOpen(true);
      },
    },
  ];

  /* ------------------------------------------------------------------ */
  /* Filter inputs                                                       */
  /* ------------------------------------------------------------------ */
  const searchInputEl = (
    <div className="relative w-full">
      <Search
        fontSize="small"
        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
      />
      <input
        type="text"
        value={searchInput}
        onChange={handleSearchChange}
        placeholder="Search name, SKU, tags…"
        className={`${inputClass} pl-9`}
      />
    </div>
  );

  const categorySelectEl = (
    <select
      name="categoryId"
      value={filters.categoryId}
      onChange={handleSelectChange}
      className={`${inputClass} capitalize`}
    >
      <option value="">All categories</option>
      {categories.map((cat) => (
        <option key={cat.id} value={cat.id}>
          {cat.name}
        </option>
      ))}
    </select>
  );

  const statusSelectEl = (
    <select
      name="status"
      value={filters.status}
      onChange={handleSelectChange}
      className={`${inputClass} capitalize`}
    >
      <option value="">All status</option>
      <option value="active">Active</option>
      <option value="inactive">Inactive</option>
      <option value="draft">Draft</option>
    </select>
  );

  const showSkeleton = loading && products.length === 0 && !error;

  if (showSkeleton) {
    return (
      <div className="mx-auto w-full max-w-6xl overflow-x-clip">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="h-7 w-32 animate-pulse rounded bg-muted" />
          <div className="h-9 w-64 animate-pulse rounded bg-muted" />
        </div>
        <div className="overflow-hidden rounded-lg bg-card">
          <div className="space-y-4 p-4 sm:p-6">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="flex items-center gap-4">
                <div className="h-10 w-10 animate-pulse rounded-lg bg-muted" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 w-3/4 animate-pulse rounded bg-muted" />
                  <div className="h-3 w-1/2 animate-pulse rounded bg-muted" />
                </div>
                <div className="h-6 w-16 animate-pulse rounded-full bg-muted" />
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center px-4">
        <div className="w-full max-w-sm rounded-lg bg-destructive/10 p-4 sm:p-5 text-center text-destructive">
          <p className="font-semibold">Something went wrong</p>
          <p className="mt-1 text-sm">{error}</p>
          <button
            onClick={() => void fetchProducts()}
            className="mt-4 rounded-lg bg-destructive/15 px-4 py-1.5 text-sm font-medium transition hover:bg-destructive/25"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-6xl overflow-x-clip">
      {/* -------------------------------------------------------------- */}
      {/* Header — inline on desktop: title · search · filters · action  */}
      {/* -------------------------------------------------------------- */}
      <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:gap-2">
        {/* Mobile: search on top, then Filters + New product row */}
        <div className="flex flex-col gap-2 md:hidden">
          <div className="relative w-full">
            <Search
              fontSize="small"
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
            />
            <input
              type="search"
              value={mobileSearch}
              onChange={handleMobileSearchChange}
              placeholder="Search products…"
              aria-label="Search products"
              className={`${inputClass} pl-9`}
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsMobileFiltersOpen(true)}
              className="relative inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-muted px-3.5 py-2 text-sm font-medium text-foreground transition hover:bg-muted/80"
              aria-label="Open filters"
            >
              <FilterList fontSize="small" />
              <span>Filters</span>
              {activeFilterCount > 0 && (
                <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-primary px-1.5 text-xs font-semibold text-primary-foreground">
                  {activeFilterCount}
                </span>
              )}
            </button>

            <Link
              href="/catalog/products/new"
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-sm font-medium text-primary-foreground transition hover:bg-primary/90"
            >
              <Add fontSize="small" />
              New product
            </Link>
          </div>
        </div>

        {/* Desktop: inline search + category + status + clear */}
        <div className="hidden min-w-0 flex-1 items-center gap-2 md:flex">
          <div className="min-w-0 max-w-xs flex-1">{searchInputEl}</div>
          <div className="w-40 shrink-0">{categorySelectEl}</div>
          <div className="w-32 shrink-0">{statusSelectEl}</div>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleClearFilters}
              aria-label="Clear filters"
              title="Clear filters"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition hover:bg-muted hover:text-foreground"
            >
              <Close fontSize="small" />
            </button>
          )}
        </div>

        {/* Desktop: New product */}
        <Link
          href="/catalog/products/new"
          className="hidden shrink-0 items-center justify-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-sm font-medium text-primary-foreground transition hover:bg-primary/90 md:inline-flex"
        >
          <Add fontSize="small" />
          New product
        </Link>
      </div>

      {/* Draft banner */}
      {draftSummary && (
        <div className="mb-4 flex flex-col gap-3 rounded-lg bg-amber-50/60 p-3.5 sm:flex-row sm:items-center sm:justify-between dark:bg-amber-500/10">
          <div className="flex min-w-0 items-start gap-3">
            <EditNote className="mt-0.5 shrink-0 text-amber-600 dark:text-amber-400" />
            <div className="min-w-0">
              <div className="text-sm font-medium text-foreground">
                Unfinished draft
                {draftSummary.name ? (
                  <span className="font-normal text-muted-foreground">
                    {" "}
                    — {draftSummary.name}
                  </span>
                ) : null}
              </div>
              <div className="text-xs text-muted-foreground">
                You have an unsaved product. Continue where you left off, or
                discard it to start fresh.
              </div>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={handleDiscardDraft}
              disabled={isDiscardingDraft}
              className="rounded-lg bg-muted px-3 py-1.5 text-sm font-medium text-foreground transition hover:bg-muted/80 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isDiscardingDraft ? "Discarding…" : "Discard"}
            </button>
            <button
              type="button"
              onClick={handleContinueDraft}
              disabled={isDiscardingDraft}
              className="rounded-lg bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Continue editing
            </button>
          </div>
        </div>
      )}

      {/* Mobile filter sheet */}
      <BottomSheet
        isOpen={isMobileFiltersOpen}
        onClose={() => setIsMobileFiltersOpen(false)}
        title="Search & Filters"
      >
        <div className="flex flex-col gap-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
              Search
            </label>
            {searchInputEl}
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
              Category
            </label>
            {categorySelectEl}
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
              Status
            </label>
            {statusSelectEl}
          </div>

          <div className="flex items-center gap-2 pt-2">
            <button
              type="button"
              onClick={handleClearFilters}
              disabled={!hasActiveFilters}
              className="flex-1 rounded-xl bg-muted px-4 py-2.5 text-sm font-medium text-foreground transition hover:bg-muted/80 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Clear all
            </button>
            <button
              type="button"
              onClick={() => setIsMobileFiltersOpen(false)}
              className="flex-1 rounded-xl bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground transition hover:bg-primary/90"
            >
              Done
            </button>
          </div>
        </div>
      </BottomSheet>

      {/* Card */}
      <div className="min-w-0 overflow-hidden rounded-lg bg-card text-card-foreground">
        {/* Card header */}
        <div className="flex items-center justify-between px-3 py-3 sm:px-4">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-foreground">
              All products
            </h2>
            {total > 0 && (
              <span className="inline-flex items-center rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
                {total}
              </span>
            )}
          </div>
          {loading && (
            <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary" />
              Loading…
            </span>
          )}
        </div>

        {/* Statistics line */}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-y border-border/60 bg-muted/20 px-4 py-2.5 text-xs">
          <StatItem label="Total" value={total} />
          <span className="hidden h-3 w-px bg-border sm:block" />
          <StatItem
            label="Active"
            value={stats.active}
            dotClass="bg-emerald-500"
          />
          <StatItem
            label="Inactive"
            value={stats.inactive}
            dotClass="bg-slate-400"
          />
          <StatItem label="Draft" value={stats.draft} dotClass="bg-amber-500" />
        </div>

        {/* ----------------------- DESKTOP TABLE ----------------------- */}
        <div className="hidden md:block">
          <div className="w-full min-w-0 overflow-x-auto">
            <table className="w-full table-fixed text-sm">
              <colgroup>
                <col style={{ width: "36%" }} />
                <col style={{ width: "14%" }} />
                <col style={{ width: "14%" }} />
                <col style={{ width: "16%" }} />
                <col style={{ width: "16%" }} />
                <col style={{ width: "6%" }} />
              </colgroup>
              <thead>
                <tr className="bg-muted/40">
                  <th className="px-4 py-2.5 text-left text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    Product
                  </th>
                  <th className="px-4 py-2.5 text-left text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    SKU
                  </th>
                  <th className="px-4 py-2.5 text-left text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    Price
                  </th>
                  <th className="px-4 py-2.5 text-left text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    Stock
                  </th>
                  <th className="px-4 py-2.5 text-left text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    Category
                  </th>
                  <th className="px-4 py-2.5 text-right text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {products.length === 0 ? (
                  <tr>
                    <td colSpan={6}>
                      {loading ? (
                        <div className="flex items-center justify-center px-5 py-16">
                          <span className="h-6 w-6 animate-spin rounded-full border-2 border-border border-t-primary" />
                        </div>
                      ) : (
                        <EmptyState
                          hasActiveFilters={hasActiveFilters}
                          onClearFilters={handleClearFilters}
                        />
                      )}
                    </td>
                  </tr>
                ) : (
                  products.map((product) => (
                    <tr
                      key={product._id}
                      className="group transition-colors hover:bg-muted/40"
                    >
                      <td className="px-3 py-3 sm:px-4">
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-10 flex-none items-center justify-center overflow-hidden rounded-lg bg-muted">
                            {product.images?.[0] ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={product.images[0]}
                                alt={product.name}
                                loading="lazy"
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <Inventory2
                                fontSize="small"
                                className="text-muted-foreground"
                              />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex min-w-0 items-center gap-2">
                              <Link
                                href={`/catalog/products/edit/${product._id}`}
                                className="block truncate text-sm font-medium text-foreground transition hover:text-primary"
                              >
                                {product.name || "Untitled"}
                              </Link>
                              <StatusBadge status={product.status} />
                              {hasFrenchTranslation(product) ? (
                                <FrenchBadge />
                              ) : null}
                            </div>
                            {product.tags?.length > 0 && (
                              <p className="truncate text-xs text-muted-foreground">
                                {product.tags.slice(0, 3).join(" · ")}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3 sm:px-4">
                        <div className="truncate font-mono text-xs text-muted-foreground">
                          {product.sku || "—"}
                        </div>
                      </td>
                      <td className="px-3 py-3 sm:px-4">
                        <div className="truncate font-medium text-foreground">
                          CFA{" "}
                          {(product.listPrice || product.price || 0).toFixed(2)}
                        </div>
                      </td>
                      <td className="px-3 py-3 sm:px-4">
                        <div className="flex items-center gap-2">
                          <StockBadge product={product} />
                          <span className="text-xs text-muted-foreground">
                            ({product.quantity ?? 0})
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-3 sm:px-4">
                        <div className="truncate">
                          <span className="inline-flex max-w-full items-center truncate rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
                            {getCategoryName(product.categoryId)}
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-3 sm:px-4 text-right">
                        <div className="flex justify-end">
                          <PopoverMenu
                            ariaLabel={`Actions for ${product.name}`}
                            items={buildActionItems(product)}
                          />
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* ------------------------ MOBILE CARDS ----------------------- */}
        <div className="md:hidden">
          {products.length === 0 ? (
            loading ? (
              <div className="flex items-center justify-center px-5 py-16">
                <span className="h-6 w-6 animate-spin rounded-full border-2 border-border border-t-primary" />
              </div>
            ) : (
              <EmptyState
                hasActiveFilters={hasActiveFilters}
                onClearFilters={handleClearFilters}
              />
            )
          ) : (
            <ul className="divide-y divide-border/60">
              {products.map((product) => (
                <li key={product._id} className="p-4">
                  <div className="flex items-start gap-3">
                    <div className="flex h-12 w-12 flex-none items-center justify-center overflow-hidden rounded-lg bg-muted">
                      {product.images?.[0] ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={product.images[0]}
                          alt={product.name}
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <Inventory2
                          fontSize="small"
                          className="text-muted-foreground"
                        />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex min-w-0 items-center gap-2">
                        <Link
                          href={`/catalog/products/edit/${product._id}`}
                          className="block truncate text-sm font-medium text-foreground transition hover:text-primary"
                        >
                          {product.name || "Untitled"}
                        </Link>
                        <StatusBadge status={product.status} />
                        {hasFrenchTranslation(product) ? <FrenchBadge /> : null}
                      </div>
                      {product.tags?.length > 0 && (
                        <p className="mt-0.5 truncate text-xs text-muted-foreground">
                          {product.tags.slice(0, 3).join(" · ")}
                        </p>
                      )}
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                          {getCategoryName(product.categoryId)}
                        </span>
                        <StockBadge product={product} />
                        <span className="text-[11px] text-muted-foreground">
                          Qty: {product.quantity ?? 0}
                        </span>
                      </div>
                      <div className="mt-2 flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] text-muted-foreground">
                          {product.sku || "—"}
                        </span>
                        <span className="text-sm font-semibold text-foreground">
                          CFA{" "}
                          {(product.listPrice || product.price || 0).toFixed(2)}
                        </span>
                      </div>
                    </div>

                    <div className="flex-none">
                      <PopoverMenu
                        ariaLabel={`Actions for ${product.name}`}
                        items={buildActionItems(product)}
                      />
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between gap-4 px-4 py-2.5">
            <p className="text-xs text-muted-foreground">
              Showing{" "}
              <span className="font-medium text-foreground">
                {products.length}
              </span>{" "}
              of <span className="font-medium text-foreground">{total}</span>{" "}
              products
            </p>
            <div className="flex items-center gap-1">
              <button
                onClick={() => goToPage(page - 1)}
                disabled={page === 1 || loading}
                className="rounded-lg bg-muted px-3 py-1.5 text-xs font-medium text-foreground transition hover:bg-muted/80 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Previous
              </button>
              <span className="px-3 text-xs text-muted-foreground">
                <span className="font-medium text-foreground">{page}</span> /{" "}
                {totalPages}
              </span>
              <button
                onClick={() => goToPage(page + 1)}
                disabled={page === totalPages || loading}
                className="rounded-lg bg-muted px-3 py-1.5 text-xs font-medium text-foreground transition hover:bg-muted/80 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Delete confirmation */}
      <ConfirmDialog
        isOpen={isDeleteOpen}
        onClose={() => {
          if (!isDeleting) {
            setIsDeleteOpen(false);
            setDeleteTarget(null);
          }
        }}
        onConfirm={confirmDelete}
        title="Delete Product"
        message={`Are you sure you want to delete "${deleteTarget?.name || "this product"}"? This action cannot be undone.`}
        confirmLabel={isDeleting ? "Deleting..." : "Delete"}
        danger
      />

      {/* Recreate confirmation */}
      <ConfirmDialog
        isOpen={!!recreateTarget}
        onClose={() => {
          if (!isRecreating) setRecreateTarget(null);
        }}
        onConfirm={confirmRecreate}
        title="Recreate Product"
        message={`"${recreateTarget?.name || "This product"}" will be staged as a new draft and you'll be redirected to the create page. The original stays untouched until you click Save on the new product. Continue?`}
        confirmLabel={isRecreating ? "Staging..." : "Recreate"}
      />

      {/* Edit Category dialog */}
      {categoryTarget && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
          onClick={() => {
            if (!isSavingCategory) setCategoryTarget(null);
          }}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full rounded-t-2xl bg-card p-4 sm:p-5 text-card-foreground sm:max-w-md sm:rounded-2xl sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-semibold tracking-tight">
              Edit category
            </h3>
            <p className="mb-4 mt-1 text-sm text-muted-foreground">
              Change the category for{" "}
              <span className="font-medium text-foreground">
                {categoryTarget.name || "this product"}
              </span>
              .
            </p>

            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
              Category
            </label>
            <select
              value={newCategoryId}
              onChange={(e) => setNewCategoryId(e.target.value)}
              disabled={isSavingCategory}
              className={`${inputClass} mb-5`}
            >
              <option value="" disabled>
                Select a category…
              </option>
              {allCategories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCategoryTarget(null)}
                disabled={isSavingCategory}
                className="rounded-lg bg-muted px-4 py-2 text-sm font-medium text-foreground transition hover:bg-muted/80 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmCategoryChange}
                disabled={isSavingCategory || !newCategoryId}
                className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isSavingCategory ? "Saving…" : "Save"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Status dialog */}
      {statusTarget && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
          onClick={() => {
            if (!isSavingStatus) setStatusTarget(null);
          }}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full rounded-t-2xl bg-card p-4 sm:p-5 text-card-foreground sm:max-w-md sm:rounded-2xl sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-semibold tracking-tight">
              Change status
            </h3>
            <p className="mb-4 mt-1 text-sm text-muted-foreground">
              Update the status for{" "}
              <span className="font-medium text-foreground">
                {statusTarget.name || "this product"}
              </span>
              .
            </p>

            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
              Status
            </label>
            <select
              value={newStatus}
              onChange={(e) =>
                setNewStatus(e.target.value as "active" | "inactive")
              }
              disabled={isSavingStatus}
              className={`${inputClass} mb-5 capitalize`}
            >
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setStatusTarget(null)}
                disabled={isSavingStatus}
                className="rounded-lg bg-muted px-4 py-2 text-sm font-medium text-foreground transition hover:bg-muted/80 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmStatusChange}
                disabled={isSavingStatus}
                className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isSavingStatus ? "Saving…" : "Save"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Quantity dialog */}
      {quantityTarget && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
          onClick={() => {
            if (!isSavingQuantity) setQuantityTarget(null);
          }}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full rounded-t-2xl bg-card p-4 sm:p-5 text-card-foreground sm:max-w-md sm:rounded-2xl sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-semibold tracking-tight">
              Update quantity
            </h3>
            <p className="mb-4 mt-1 text-sm text-muted-foreground">
              Set stock on hand for{" "}
              <span className="font-medium text-foreground">
                {quantityTarget.name || "this product"}
              </span>
              .
            </p>

            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
              Quantity
            </label>
            <input
              type="number"
              min={0}
              step={1}
              inputMode="numeric"
              value={newQuantity}
              onChange={(e) => setNewQuantity(e.target.value)}
              disabled={isSavingQuantity}
              className={`${inputClass} mb-5`}
              autoFocus
            />

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setQuantityTarget(null)}
                disabled={isSavingQuantity}
                className="rounded-lg bg-muted px-4 py-2 text-sm font-medium text-foreground transition hover:bg-muted/80 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmQuantityChange}
                disabled={isSavingQuantity || newQuantity.trim() === ""}
                className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isSavingQuantity ? "Saving…" : "Save"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* View stats dialog */}
      {statsTarget && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
          onClick={() => setStatsTarget(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full rounded-t-2xl bg-card p-4 text-card-foreground sm:max-w-lg sm:rounded-2xl sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-semibold tracking-tight">
                  Marketing stats
                </h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  {statsTarget.name || "This product"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStatsTarget(null)}
                className="rounded-lg p-1.5 text-muted-foreground transition hover:bg-muted hover:text-foreground"
                aria-label="Close"
              >
                <Close fontSize="small" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {[
                ["Views", statsTarget.stats?.views],
                ["Cart adds", statsTarget.stats?.cartAdds],
                ["Purchases", statsTarget.stats?.purchases],
                ["Likes", statsTarget.stats?.likes],
                ["Wishlist", statsTarget.stats?.wishlistCount],
                ["Shares", statsTarget.stats?.shares],
                ["Revenue", statsTarget.stats?.revenue],
                ["Rating", statsTarget.ratingCount ? `${Number(statsTarget.ratingAverage ?? 0).toFixed(1)} (${statsTarget.ratingCount})` : "—"],
              ].map(([label, value]) => (
                <div key={String(label)} className="rounded-lg bg-muted/50 p-3">
                  <p className="text-[11px] text-muted-foreground">{label}</p>
                  <p className="mt-0.5 text-sm font-semibold text-foreground">
                    {value == null ? "—" : String(value)}
                  </p>
                </div>
              ))}
            </div>

            <div className="mt-5">
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Enabled flags
              </h4>
              <div className="space-y-1.5">
                {[
                  ["Featured", !!statsTarget.isFeatured, ""],
                  ["Bestseller", !!statsTarget.isBestseller, statsTarget.bestsellerRank ? `Rank #${statsTarget.bestsellerRank}` : ""],
                  ["Trending", !!statsTarget.isTrending, statsTarget.trendingRank ? `Rank #${statsTarget.trendingRank}` : ""],
                  ["New arrival", !!statsTarget.newArrival, ""],
                ].map(([label, enabled, detail]) => (
                  <div
                    key={String(label)}
                    className="flex items-center justify-between gap-3 rounded-lg border border-border/60 px-3 py-2"
                  >
                    <span className="text-sm text-foreground">{label}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                        enabled
                          ? "bg-emerald-500/10 text-emerald-600"
                          : "bg-muted text-muted-foreground"
                      }`}
                    >
                      {enabled ? `Enabled${detail ? ` · ${detail}` : ""}` : "Disabled"}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <p className="mt-4 text-[11px] text-muted-foreground">
              Last metrics update:{" "}
              {statsTarget.metricsUpdatedAt
                ? new Date(statsTarget.metricsUpdatedAt).toLocaleString()
                : "—"}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ProductsPage() {
  const { user } = useAuth();
  const storeWorkspace = useSellerStoreWorkspace(user?.role);
  if (storeWorkspace === null) {
    return <div className="py-16 text-center text-sm text-muted-foreground">Loading workspace…</div>;
  }
  return storeWorkspace ? (
    <SellerCatalogContent />
  ) : (
    <AdminProductsPage />
  );
}
