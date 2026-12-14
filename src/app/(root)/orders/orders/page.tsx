// app/orders/orders/page.tsx
"use client";

import {
  createOrderShipment,
  deleteOrder,
  findOrders,
  updateOrderStatus,
} from "@/lib/api/order";
import {
  Delete,
  FilterList,
  Visibility,
  Edit,
  MoreVert,
  Search,
  SearchOff,
  OpenInNew,
} from "@mui/icons-material";
import Link from "next/link";
import React, { useEffect, useState, useCallback, useMemo, memo } from "react";
import { SkeletonLoader } from "./_component/SkeletonLoader";
import SearchFilter from "../components/SearchFilter";
import { ConfirmDialog } from "@/components/ux/ConfirmDialog";
import { Modal } from "@/components/ux/Modal";
import { BottomSheet } from "@/components/ux/BottomSheet";
import { PopoverMenu, type PopoverMenuItem } from "@/components/ux/PopoverMenu";
import { useUnreadOrderNotifications } from "@/app/(root)/settings/notifications/_component/hooks/useUnreadOrderNotifications";
import { OrderDetailsContent } from "./_component/OrderDetailsPage";
import { useAuth } from "@/hooks/useAuth";
import SellerOrdersContent from "@/components/seller/SellerOrdersContent";
import { useSellerStoreWorkspace } from "@/hooks/useSellerStoreWorkspace";
import {
  nextStatuses,
  normalizeOrderStatus,
  ORDER_STATUS_LABELS,
  type LifecycleStatus,
} from "@/lib/order-status";

type OrderStatus =
  | "pending"
  | "confirmed"
  | "processing"
  | "shipped"
  | "delivered"
  | "return_requested"
  | "returned"
  | "cancelled"
  | "in transit"
  | "completed";

type PaymentStatus =
  | "pending"
  | "cancelled"
  | "cod_pending"
  | "paid"
  | "failed"
  | "refunded";

interface FilterOptions {
  search: string;
  orderStatus: string;
  paymentStatus: string;
  dateFrom: string;
  dateTo: string;
}

/**
 * `confirmed` is set automatically by the backend once payment succeeds and
 * stock is committed. It is only offered manually for offline/cash methods.
 */
function manualNextStatuses(order: any): readonly LifecycleStatus[] {
  const method = String(order?.paymentMethod ?? "").toLowerCase();
  const isOffline = ["cash", "cod", "cash_on_delivery"].includes(method);
  return nextStatuses(order?.orderStatus).filter(
    (status) => status !== "confirmed" || order?.paymentStatus === "paid" || isOffline,
  );
}

/* ------------------------------------------------------------------ */
/* Module-scope styles + badges                                        */
/* ------------------------------------------------------------------ */
const statusStyles: Record<string, string> = {
  confirmed:
    "bg-cyan-50 text-cyan-700 ring-cyan-600/20 dark:bg-cyan-500/10 dark:text-cyan-400 dark:ring-cyan-500/20",
  delivered:
    "bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-400 dark:ring-emerald-500/20",
  completed:
    "bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-400 dark:ring-emerald-500/20",
  processing:
    "bg-blue-50 text-blue-700 ring-blue-600/20 dark:bg-blue-500/10 dark:text-blue-400 dark:ring-blue-500/20",
  shipped:
    "bg-indigo-50 text-indigo-700 ring-indigo-600/20 dark:bg-indigo-500/10 dark:text-indigo-400 dark:ring-indigo-500/20",
  "in transit":
    "bg-violet-50 text-violet-700 ring-violet-600/20 dark:bg-violet-500/10 dark:text-violet-400 dark:ring-violet-500/20",
  pending:
    "bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-400 dark:ring-amber-500/20",
  cancelled:
    "bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-500/10 dark:text-rose-400 dark:ring-rose-500/20",
  return_requested:
    "bg-orange-50 text-orange-700 ring-orange-600/20 dark:bg-orange-500/10 dark:text-orange-400 dark:ring-orange-500/20",
  returned:
    "bg-slate-100 text-slate-700 ring-slate-600/20 dark:bg-slate-500/10 dark:text-slate-400 dark:ring-slate-500/20",
};

const paymentStyles: Record<string, string> = {
  paid: "bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-400 dark:ring-emerald-500/20",
  cod_pending:
    "bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-400 dark:ring-amber-500/20",
  pending:
    "bg-slate-100 text-slate-700 ring-slate-600/20 dark:bg-slate-500/10 dark:text-slate-400 dark:ring-slate-500/20",
  failed:
    "bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-500/10 dark:text-rose-400 dark:ring-rose-500/20",
  cancelled:
    "bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-500/10 dark:text-rose-400 dark:ring-rose-500/20",
  refunded:
    "bg-violet-50 text-violet-700 ring-violet-600/20 dark:bg-violet-500/10 dark:text-violet-400 dark:ring-violet-500/20",
};

const StatusBadge = memo(function StatusBadge({ status }: { status: string }) {
  const key = status?.toLowerCase() ?? "pending";
  const cls = statusStyles[key] ?? statusStyles.pending;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ring-1 ring-inset ${cls}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />
      {status?.replace(/_/g, " ") || "pending"}
    </span>
  );
});

const PaymentBadge = memo(function PaymentBadge({
  status,
}: {
  status: string;
}) {
  const key = status?.toLowerCase() ?? "pending";
  const cls = paymentStyles[key] ?? paymentStyles.pending;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ring-1 ring-inset ${cls}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />
      {status?.replace(/_/g, " ") || "pending"}
    </span>
  );
});

const EmptyState = memo(function EmptyState({
  hasActiveFilters,
}: {
  hasActiveFilters: boolean;
}) {
  return (
    <div className="flex flex-col items-center justify-center px-5 py-16 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-muted">
        <SearchOff className="text-muted-foreground" />
      </div>
      <p className="text-sm font-medium text-foreground">No orders found</p>
      <p className="mt-1 text-xs text-muted-foreground">
        {hasActiveFilters
          ? "Try adjusting your filters."
          : "Orders will appear here once customers start buying."}
      </p>
    </div>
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

function initials(order: any): string {
  const a = order?.firstName?.[0] ?? "";
  const b = order?.lastName?.[0] ?? "";
  return `${a}${b}`.toUpperCase() || "?";
}

function formatDate(iso: string | Date): string {
  return new Date(iso).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

/* ------------------------------------------------------------------ */
/* isMobile — swaps Modal ↔ BottomSheet for the details popup         */
/* ------------------------------------------------------------------ */
function useIsMobile(breakpoint = 768) {
  const [isMobile, setIsMobile] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia(`(max-width: ${breakpoint - 1}px)`);
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, [breakpoint]);
  return isMobile;
}

const AllOrderPage = () => {
  const { markAllRead } = useUnreadOrderNotifications();
  const isMobile = useIsMobile();

  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalOrders, setTotalOrders] = useState(0);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [deleteOrderNumber, setDeleteOrderNumber] = useState<string | null>(
    null,
  );

  const [isStatusModalOpen, setIsStatusModalOpen] = useState(false);
  const [statusUpdateOrder, setStatusUpdateOrder] = useState<any | null>(null);
  const [selectedNewStatus, setSelectedNewStatus] = useState<
    LifecycleStatus | ""
  >("");
  const [statusNote, setStatusNote] = useState("");
  const [updatingStatus, setUpdatingStatus] = useState(false);

  /* Order details popup state */
  const [viewOrderNumber, setViewOrderNumber] = useState<string | null>(null);
  const [viewOrderData, setViewOrderData] = useState<any | null>(null);
  const [viewOrderLoading, setViewOrderLoading] = useState(false);

  const [filters, setFilters] = useState<FilterOptions>({
    search: "",
    orderStatus: "",
    paymentStatus: "",
    dateFrom: "",
    dateTo: "",
  });

  const [isMobileFiltersOpen, setIsMobileFiltersOpen] = useState(false);
  const [creatingShipment, setCreatingShipment] = useState(false);
  const [mobileSearch, setMobileSearch] = useState("");

  const limit = 10;

  const fetchOrders = useCallback(
    async (currentPage: number, currentFilters: FilterOptions) => {
      setLoading(true);
      try {
        const result = await findOrders({
          search: currentFilters.search || undefined,
          orderStatus: currentFilters.orderStatus || undefined,
          paymentStatus: currentFilters.paymentStatus || undefined,
          dateFrom: currentFilters.dateFrom
            ? new Date(currentFilters.dateFrom)
            : undefined,
          dateTo: currentFilters.dateTo
            ? new Date(currentFilters.dateTo)
            : undefined,
          page: currentPage,
          limit,
        });
        if (result && "orders" in result) {
          setOrders(result.orders as any[]);
          setTotalPages(result.totalPages || 1);
          setTotalOrders(result.total);
        } else {
          setOrders([]);
        }
      } catch (error) {
        console.error("Error fetching orders:", error);
      } finally {
        setLoading(false);
      }
    },
    [limit],
  );

  useEffect(() => {
    const t = setTimeout(() => {
      void markAllRead();
    }, 800);

    return () => clearTimeout(t);
  }, [markAllRead]);

  useEffect(() => {
    fetchOrders(page, filters);
  }, [page, filters, fetchOrders]);

  /* Keep the mobile search input in sync with external filter changes
     (e.g. when the user clears filters or edits search inside the sheet). */
  useEffect(() => {
    setMobileSearch(filters.search);
  }, [filters.search]);

  /* Debounce the mobile search input back into the filter state. */
  useEffect(() => {
    if (mobileSearch === filters.search) return;
    const t = setTimeout(() => {
      setFilters((prev) =>
        prev.search === mobileSearch ? prev : { ...prev, search: mobileSearch },
      );
      setPage(1);
    }, 400);
    return () => clearTimeout(t);
  }, [mobileSearch, filters.search]);

  const handleFilterChange = (newFilters: FilterOptions) => {
    setFilters(newFilters);
    setPage(1);
  };

  const handleDeleteClick = (orderNumber: string) => {
    setDeleteOrderNumber(orderNumber);
    setIsDeleteModalOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!deleteOrderNumber) return;
    setDeletingId(deleteOrderNumber);
    const result = await deleteOrder(deleteOrderNumber);
    if (result) {
      fetchOrders(page, filters);
    } else {
      console.log("Failed to delete order or order not found.");
    }
    setDeletingId(null);
    setDeleteOrderNumber(null);
    setIsDeleteModalOpen(false);
  };

  const openStatusModal = (order: any) => {
    setStatusUpdateOrder(order);
    const allowed = manualNextStatuses(order);
    setSelectedNewStatus(allowed[0] ?? "");
    setStatusNote("");
    setIsStatusModalOpen(true);
  };

  const handleStatusUpdate = async () => {
    if (!statusUpdateOrder || !selectedNewStatus) return;
    setUpdatingStatus(true);
    try {
      const result = await updateOrderStatus(statusUpdateOrder.orderNumber, {
        orderStatus: selectedNewStatus,
        note: statusNote.trim() || undefined,
      });
      if (result.success) {
        fetchOrders(page, filters);
        setIsStatusModalOpen(false);
        setStatusUpdateOrder(null);
        setSelectedNewStatus("");
        setStatusNote("");
      } else {
        console.error("Failed to update status:", result.error);
        window.alert(result.error || "Failed to update status");
      }
    } catch (error) {
      console.error("Error updating status:", error);
    } finally {
      setUpdatingStatus(false);
    }
  };

  /* ---------- Order details popup ---------- */
  const openOrderDetails = async (orderNumber: string) => {
    setViewOrderNumber(orderNumber);
    setViewOrderData(null);
    setViewOrderLoading(true);
    try {
      const res = await findOrders({ orderNumber, limit: 1 });
      const fullOrder = res && "orders" in res ? res.orders?.[0] : null;
      setViewOrderData(fullOrder ?? null);
    } catch (err) {
      console.error("Failed to load order details:", err);
      setViewOrderData(null);
    } finally {
      setViewOrderLoading(false);
    }
  };

  const closeOrderDetails = () => {
    setViewOrderNumber(null);
    setViewOrderData(null);
    setViewOrderLoading(false);
  };

  const goToPage = (newPage: number) => {
    if (newPage >= 1 && newPage <= totalPages) {
      setPage(newPage);
    }
  };

  const activeFilterCount = useMemo(() => {
    let n = 0;
    if (filters.search.trim()) n++;
    if (filters.orderStatus) n++;
    if (filters.paymentStatus) n++;
    if (filters.dateFrom) n++;
    if (filters.dateTo) n++;
    return n;
  }, [filters]);

  const stats = useMemo(() => {
    const counts = {
      pending: 0,
      confirmed: 0,
      processing: 0,
      shipped: 0,
      delivered: 0,
      cancelled: 0,
    };
    for (const o of orders) {
      const key = (o.orderStatus ?? "").toLowerCase() as keyof typeof counts;
      if (key in counts) counts[key]++;
    }
    return counts;
  }, [orders]);

  const handleClearFilters = () => {
    setFilters({
      search: "",
      orderStatus: "",
      paymentStatus: "",
      dateFrom: "",
      dateTo: "",
    });
    setPage(1);
  };

  const getOrderMenuItems = (order: any): PopoverMenuItem[] => [
    {
      key: "view",
      label: "View details",
      icon: <Visibility fontSize="small" />,
      onClick: () => openOrderDetails(order.orderNumber),
    },
    {
      key: "status",
      label: "Update status",
      icon: <Edit fontSize="small" />,
      onClick: () => openStatusModal(order),
    },
    {
      key: "delete",
      label: deletingId === order.orderNumber ? "Deleting…" : "Delete order",
      icon: <Delete fontSize="small" />,
      onClick: () => handleDeleteClick(order.orderNumber),
      danger: true,
      disabled: deletingId === order.orderNumber,
    },
  ];

  if (loading && orders.length === 0) {
    return <SkeletonLoader />;
  }

  const hasActiveFilters = activeFilterCount > 0;

  const detailsActions = viewOrderData ? (
    <>
      <Link
        href={`/orders/orders/${viewOrderData.orderNumber}`}
        className="inline-flex items-center gap-1.5 rounded-lg bg-muted px-4 py-2 text-sm font-medium text-foreground transition hover:bg-muted/80"
      >
        <OpenInNew sx={{ fontSize: 16 }} />
        Open full page
      </Link>
      <button
        type="button"
        disabled={creatingShipment}
        onClick={async () => {
          setCreatingShipment(true);
          const result = await createOrderShipment(viewOrderData.orderNumber, {});
          setCreatingShipment(false);
          if (!result.success) {
            window.alert(result.error || "Unable to create the shipment.");
            return;
          }
          const tracking = result.shipment?.trackingNumber;
          window.alert(
            tracking
              ? `Shipment created. Tracking number: ${tracking}`
              : "Shipment created.",
          );
        }}
        className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition hover:bg-primary/90 disabled:opacity-50"
      >
        {creatingShipment ? "Creating shipment…" : "Create shipment"}
      </button>
    </>
  ) : null;

  const detailsBody = viewOrderLoading ? (
    <div className="flex items-center justify-center py-16">
      <span className="h-6 w-6 animate-spin rounded-full border-2 border-border border-t-primary" />
    </div>
  ) : viewOrderData ? (
    <OrderDetailsContent order={viewOrderData} actions={detailsActions} />
  ) : (
    <p className="py-8 text-center text-sm text-muted-foreground">
      Failed to load order details.
    </p>
  );

  return (
    <div className="mx-auto w-full max-w-6xl overflow-x-clip">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Link
          href="/orders/refunds"
          className="rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground transition hover:bg-muted"
        >
          Refunds &amp; returns
        </Link>
        <Link
          href="/orders/invoices"
          className="rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground transition hover:bg-muted"
        >
          Invoices
        </Link>
        <Link
          href="/shipping/shipments"
          className="rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground transition hover:bg-muted"
        >
          Shipments
        </Link>
      </div>
      {/* Mobile search + filters trigger — only visible below md */}
      <div className="mb-4 flex items-center gap-2 md:hidden">
        <div className="relative flex-1">
          <Search
            fontSize="small"
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
          />
          <input
            type="search"
            value={mobileSearch}
            onChange={(e) => setMobileSearch(e.target.value)}
            placeholder="Search orders…"
            aria-label="Search orders"
            className="w-full rounded-lg border border-input bg-background py-2 pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground transition focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/40"
          />
        </div>
        <button
          type="button"
          onClick={() => setIsMobileFiltersOpen(true)}
          className="relative inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-muted px-3.5 py-2 text-sm font-medium text-foreground transition hover:bg-muted/80"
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
      </div>

      {/* Desktop filter bar */}
      <div className="mb-4 hidden md:block">
        <SearchFilter
          onFilterChange={handleFilterChange}
          initialFilters={filters}
        />
      </div>

      {/* Mobile filter sheet */}
      <BottomSheet
        isOpen={isMobileFiltersOpen}
        onClose={() => setIsMobileFiltersOpen(false)}
        title="Search & Filters"
      >
        <div className="flex flex-col gap-4">
          <SearchFilter
            key={isMobileFiltersOpen ? "sheet-open" : "sheet-closed"}
            onFilterChange={handleFilterChange}
            initialFilters={filters}
          />
          <div className="flex items-center gap-2 pt-2">
            <button
              type="button"
              onClick={handleClearFilters}
              disabled={activeFilterCount === 0}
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
              All orders
            </h2>
            {totalOrders > 0 && (
              <span className="inline-flex items-center rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
                {totalOrders}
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
          <StatItem label="Total" value={totalOrders} />
          <span className="hidden h-3 w-px bg-border sm:block" />
          <StatItem
            label="Pending"
            value={stats.pending}
            dotClass="bg-amber-500"
          />
          <StatItem
            label="Processing"
            value={stats.processing}
            dotClass="bg-blue-500"
          />
          <StatItem
            label="Shipped"
            value={stats.shipped}
            dotClass="bg-indigo-500"
          />
          <StatItem
            label="Delivered"
            value={stats.delivered}
            dotClass="bg-emerald-500"
          />
          <StatItem
            label="Cancelled"
            value={stats.cancelled}
            dotClass="bg-rose-500"
          />
        </div>

        {/* ----------------------- DESKTOP TABLE ----------------------- */}
        <div className="hidden md:block">
          <div className="w-full min-w-0 overflow-x-auto">
            <table className="w-full table-fixed text-sm">
              <colgroup>
                <col style={{ width: "11%" }} />
                <col style={{ width: "25%" }} />
                <col style={{ width: "12%" }} />
                <col style={{ width: "13%" }} />
                <col style={{ width: "13%" }} />
                <col style={{ width: "14%" }} />
                <col style={{ width: "12%" }} />
              </colgroup>
              <thead>
                <tr className="bg-muted/40">
                  <th className="px-4 py-2.5 text-left text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    Order
                  </th>
                  <th className="px-4 py-2.5 text-left text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    Customer
                  </th>
                  <th className="px-4 py-2.5 text-left text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    Total
                  </th>
                  <th className="px-4 py-2.5 text-left text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    Payment
                  </th>
                  <th className="px-4 py-2.5 text-left text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    Status
                  </th>
                  <th className="px-4 py-2.5 text-left text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    Date
                  </th>
                  <th className="px-4 py-2.5 text-right text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {orders.length === 0 ? (
                  <tr>
                    <td colSpan={7}>
                      <EmptyState hasActiveFilters={hasActiveFilters} />
                    </td>
                  </tr>
                ) : (
                  orders.map((order: any) => (
                    <tr
                      key={order._id}
                      className="group transition-colors hover:bg-muted/40"
                    >
                      <td className="px-3 py-3 sm:px-4">
                        <button
                          type="button"
                          onClick={() => openOrderDetails(order.orderNumber)}
                          className="block max-w-full truncate text-left font-medium text-foreground transition hover:text-primary"
                        >
                          #{order.orderNumber}
                        </button>
                      </td>
                      <td className="px-3 py-3 sm:px-4">
                        <div className="flex items-center gap-3">
                          <div className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-muted text-xs font-semibold uppercase text-muted-foreground">
                            {initials(order)}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-foreground">
                              {order.firstName} {order.lastName}
                            </p>
                            <p className="truncate text-xs text-muted-foreground">
                              {order.email}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3 sm:px-4">
                        <div className="truncate font-medium text-foreground">
                          CFA {order.total?.toFixed(2) || "0.00"}
                        </div>
                      </td>
                      <td className="px-3 py-3 sm:px-4">
                        <div className="truncate">
                          <PaymentBadge status={order.paymentStatus} />
                        </div>
                      </td>
                      <td className="px-3 py-3 sm:px-4">
                        <div className="truncate">
                          <StatusBadge status={order.orderStatus} />
                        </div>
                      </td>
                      <td className="px-3 py-3 sm:px-4">
                        <div className="truncate text-muted-foreground">
                          {formatDate(order.createdAt)}
                        </div>
                      </td>
                      <td className="px-3 py-3 sm:px-4 text-right">
                        <div className="flex justify-end">
                          <PopoverMenu
                            items={getOrderMenuItems(order)}
                            ariaLabel={`Actions for order ${order.orderNumber}`}
                            trigger={<MoreVert fontSize="small" />}
                            align="right"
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
          {orders.length === 0 ? (
            <EmptyState hasActiveFilters={hasActiveFilters} />
          ) : (
            <ul className="divide-y divide-border/60">
              {orders.map((order: any) => (
                <li key={order._id} className="p-4">
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => openOrderDetails(order.orderNumber)}
                          className="truncate text-left font-medium text-foreground transition hover:text-primary"
                        >
                          #{order.orderNumber}
                        </button>
                        <span className="shrink-0 text-sm font-semibold text-foreground">
                          CFA {order.total?.toFixed(2) || "0.00"}
                        </span>
                      </div>

                      <div className="mt-2 flex items-center gap-3">
                        <div className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-muted text-xs font-semibold uppercase text-muted-foreground">
                          {initials(order)}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-foreground">
                            {order.firstName} {order.lastName}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            {order.email}
                          </p>
                        </div>
                      </div>

                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <StatusBadge status={order.orderStatus} />
                        <PaymentBadge status={order.paymentStatus} />
                      </div>

                      <p className="mt-2 text-xs text-muted-foreground">
                        {formatDate(order.createdAt)}
                      </p>
                    </div>

                    <div className="flex-none">
                      <PopoverMenu
                        items={getOrderMenuItems(order)}
                        ariaLabel={`Actions for order ${order.orderNumber}`}
                        trigger={<MoreVert fontSize="small" />}
                        align="right"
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
                {orders.length}
              </span>{" "}
              of{" "}
              <span className="font-medium text-foreground">{totalOrders}</span>{" "}
              orders
            </p>
            <div className="flex items-center gap-1">
              <button
                onClick={() => goToPage(page - 1)}
                disabled={page === 1}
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
                disabled={page === totalPages}
                className="rounded-lg bg-muted px-3 py-1.5 text-xs font-medium text-foreground transition hover:bg-muted/80 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Order details popup — Modal on desktop, BottomSheet on mobile */}
      {isMobile ? (
        <BottomSheet
          isOpen={!!viewOrderNumber}
          onClose={closeOrderDetails}
          title={
            viewOrderNumber ? `Order #${viewOrderNumber}` : "Order details"
          }
        >
          {detailsBody}
        </BottomSheet>
      ) : (
        <Modal
          isOpen={!!viewOrderNumber}
          onClose={closeOrderDetails}
          title={
            viewOrderNumber ? `Order #${viewOrderNumber}` : "Order details"
          }
          size="xl"
        >
          {detailsBody}
        </Modal>
      )}

      {/* Delete confirmation */}
      <ConfirmDialog
        isOpen={isDeleteModalOpen}
        onClose={() => setIsDeleteModalOpen(false)}
        onConfirm={handleConfirmDelete}
        title="Delete Order"
        message={`Are you sure you want to delete order #${deleteOrderNumber}? This action cannot be undone.`}
        confirmLabel="Delete"
        cancelLabel="Cancel"
        danger={true}
      />

      {/* Status update modal */}
      <Modal
        isOpen={isStatusModalOpen}
        onClose={() => setIsStatusModalOpen(false)}
        title="Update Order Status"
        size="sm"
      >
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Order #{statusUpdateOrder?.orderNumber} — current status:{" "}
            <span className="font-medium text-foreground">
              {ORDER_STATUS_LABELS[
                normalizeOrderStatus(statusUpdateOrder?.orderStatus)
              ] ?? "Pending"}
            </span>
          </p>

          {manualNextStatuses(statusUpdateOrder).length === 0 ? (
            <p className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
              This order is in a terminal status — no further transitions.
            </p>
          ) : (
            <>
              <div>
                <label
                  htmlFor="status-select"
                  className="block text-sm font-medium text-foreground"
                >
                  Next status
                </label>
                <select
                  id="status-select"
                  value={selectedNewStatus}
                  onChange={(e) =>
                    setSelectedNewStatus(e.target.value as LifecycleStatus)
                  }
                  className="mt-1 block w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground transition focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/40"
                >
                  {manualNextStatuses(statusUpdateOrder).map((s) => (
                    <option key={s} value={s}>
                      {ORDER_STATUS_LABELS[s]}
                    </option>
                  ))}
                </select>
                <p className="mt-1.5 text-[12px] text-muted-foreground">
                  Only valid transitions are listed. `Confirmed` is applied
                  automatically after a successful payment; it is offered here
                  only for cash/COD orders.
                </p>
              </div>

              <div>
                <label
                  htmlFor="status-note"
                  className="block text-sm font-medium text-foreground"
                >
                  Note (optional)
                </label>
                <textarea
                  id="status-note"
                  value={statusNote}
                  onChange={(e) => setStatusNote(e.target.value)}
                  rows={2}
                  className="mt-1 block w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground transition focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/40"
                  placeholder="e.g. handed to carrier"
                />
              </div>
            </>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              className="rounded-lg bg-muted px-4 py-2 text-sm font-medium text-foreground transition hover:bg-muted/80"
              onClick={() => setIsStatusModalOpen(false)}
              disabled={updatingStatus}
            >
              Cancel
            </button>
            <button
              type="button"
              className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition hover:bg-primary/90 disabled:opacity-50"
              onClick={handleStatusUpdate}
              disabled={updatingStatus || !selectedNewStatus}
            >
              {updatingStatus ? "Updating..." : "Update Status"}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default function OrdersPage() {
  const { user } = useAuth();
  const storeWorkspace = useSellerStoreWorkspace(user?.role);
  if (storeWorkspace === null) {
    return <div className="py-16 text-center text-sm text-muted-foreground">Loading workspace…</div>;
  }
  return storeWorkspace ? (
    <SellerOrdersContent />
  ) : (
    <AllOrderPage />
  );
}
