"use client";

// app/payment/expenses/page.tsx
// Expense ledger: record business expenses, approve/reject them and remove
// mistakes. Expense rows feed the finance charts (approved only).

import { useCallback, useEffect, useState } from "react";
import { Add, Close, Delete, Search, SearchOff } from "@mui/icons-material";
import { toast } from "react-hot-toast";
import {
  createExpense,
  deleteExpense,
  listExpenses,
  updateExpense,
  type ApiExpense,
} from "@/lib/api/expense";

const INPUT_CLASS =
  "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground transition placeholder:text-muted-foreground/70 focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/40";

const statusStyles: Record<string, string> = {
  pending: "bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-400",
  approved: "bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-400",
  rejected: "bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-500/10 dark:text-rose-400",
};

function money(value: unknown): string {
  const n = Number(value ?? 0);
  return `${
    Number.isFinite(n) ? n.toLocaleString("en-US") : "0"
  } F`;
}

function formatDate(value?: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString();
}

function StatusBadge({ status }: { status: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ring-1 ring-inset ${
        statusStyles[status] ?? statusStyles.pending
      }`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />
      {status || "pending"}
    </span>
  );
}

export default function ExpensesPage() {
  const [expenses, setExpenses] = useState<ApiExpense[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(0);
  const [status, setStatus] = useState("all");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    category: "General",
    description: "",
    amount: "",
    date: new Date().toISOString().slice(0, 10),
  });

  const load = useCallback(async () => {
    setLoading(true);
    const result = await listExpenses({
      page,
      limit: 20,
      status: status === "all" ? undefined : status,
      search: query.trim() || undefined,
    });
    if (!result.success) {
      toast.error(result.error ?? "Unable to load expenses.");
      setExpenses([]);
      setTotal(0);
      setPages(0);
    } else {
      setExpenses(result.expenses);
      setTotal(result.total);
      setPages(result.pages);
    }
    setLoading(false);
  }, [page, status, query]);

  useEffect(() => {
    void load();
  }, [load]);

  const submit = async () => {
    const amount = Number(form.amount);
    if (!form.description.trim() || !Number.isFinite(amount) || amount <= 0) {
      toast.error("Enter a description and a positive amount.");
      return;
    }
    setSaving(true);
    const result = await createExpense({
      category: form.category.trim() || "General",
      description: form.description.trim(),
      amount,
      date: form.date,
      status: "pending",
    });
    setSaving(false);
    if (!result.success) {
      toast.error(result.error ?? "Unable to create the expense.");
      return;
    }
    toast.success("Expense recorded.");
    setFormOpen(false);
    setForm({
      category: "General",
      description: "",
      amount: "",
      date: new Date().toISOString().slice(0, 10),
    });
    void load();
  };

  const setExpenseStatus = async (expense: ApiExpense, next: "approved" | "rejected" | "pending") => {
    setBusy(expense._id);
    const result = await updateExpense(expense._id, { status: next });
    setBusy(null);
    if (!result.success) {
      toast.error(result.error ?? "Unable to update the expense.");
      return;
    }
    toast.success(`Expense ${next}.`);
    void load();
  };

  const remove = async (expense: ApiExpense) => {
    if (!window.confirm("Delete this expense?")) return;
    setBusy(expense._id);
    const result = await deleteExpense(expense._id);
    setBusy(null);
    if (!result.success) {
      toast.error(result.error ?? "Unable to delete the expense.");
      return;
    }
    toast.success("Expense deleted.");
    void load();
  };

  return (
    <div className="min-h-screen bg-background">
      <div className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-semibold text-foreground">Expenses</h1>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {total} expense record{total === 1 ? "" : "s"}
            </p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                className={`${INPUT_CLASS} pl-9`}
                placeholder="Description or category"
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
            <select
              className={INPUT_CLASS}
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setPage(1);
              }}
            >
              <option value="all">All statuses</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
            </select>
            <button
              type="button"
              onClick={() => setFormOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
            >
              <Add sx={{ fontSize: 16 }} />
              Add expense
            </button>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 py-5">
        {loading ? (
          <div className="py-16 text-center text-sm text-muted-foreground">Loading expenses…</div>
        ) : expenses.length === 0 ? (
          <div className="flex flex-col items-center rounded-xl border border-border bg-card px-6 py-16 text-center">
            <SearchOff className="mb-3 h-6 w-6 text-muted-foreground" />
            <p className="text-sm font-medium text-foreground">No expenses recorded</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Add expenses to make the finance charts and reports accurate.
            </p>
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl border border-border bg-card">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Description</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {expenses.map((expense) => (
                  <tr key={expense._id} className="border-b border-border/60 last:border-0 hover:bg-muted/30">
                    <td className="px-4 py-3 text-muted-foreground">{formatDate(expense.date)}</td>
                    <td className="px-4 py-3 text-muted-foreground">{expense.category || "General"}</td>
                    <td className="px-4 py-3 text-foreground">{expense.description || "—"}</td>
                    <td className="px-4 py-3 text-right font-medium text-foreground">{money(expense.amount)}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={String(expense.status ?? "pending")} />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1.5">
                        {expense.status !== "approved" && (
                          <button
                            type="button"
                            disabled={busy === expense._id}
                            className="rounded-md px-2 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-500/10 disabled:opacity-40"
                            onClick={() => void setExpenseStatus(expense, "approved")}
                          >
                            Approve
                          </button>
                        )}
                        {expense.status !== "rejected" && (
                          <button
                            type="button"
                            disabled={busy === expense._id}
                            className="rounded-md px-2 py-1 text-xs font-medium text-amber-700 hover:bg-amber-500/10 disabled:opacity-40"
                            onClick={() => void setExpenseStatus(expense, "rejected")}
                          >
                            Reject
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busy === expense._id}
                          className="rounded-md p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive disabled:opacity-40"
                          aria-label="Delete expense"
                          onClick={() => void remove(expense)}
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
      </div>

      {formOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Add expense"
          onClick={() => setFormOpen(false)}
        >
          <div className="w-full max-w-md rounded-xl border border-border bg-card p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-foreground">Add expense</h2>
              <button type="button" className="rounded-md p-1.5 hover:bg-muted" onClick={() => setFormOpen(false)} aria-label="Close">
                <Close className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 space-y-3">
              <label className="block text-xs font-medium text-muted-foreground">
                Description
                <input
                  className={`${INPUT_CLASS} mt-1`}
                  value={form.description}
                  onChange={(event) => setForm({ ...form, description: event.target.value })}
                  placeholder="e.g. Courier pickup"
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block text-xs font-medium text-muted-foreground">
                  Category
                  <input
                    className={`${INPUT_CLASS} mt-1`}
                    value={form.category}
                    onChange={(event) => setForm({ ...form, category: event.target.value })}
                  />
                </label>
                <label className="block text-xs font-medium text-muted-foreground">
                  Amount (F)
                  <input
                    className={`${INPUT_CLASS} mt-1`}
                    type="number"
                    min={1}
                    value={form.amount}
                    onChange={(event) => setForm({ ...form, amount: event.target.value })}
                  />
                </label>
              </div>
              <label className="block text-xs font-medium text-muted-foreground">
                Date
                <input
                  className={`${INPUT_CLASS} mt-1`}
                  type="date"
                  value={form.date}
                  onChange={(event) => setForm({ ...form, date: event.target.value })}
                />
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
                {saving ? "Saving…" : "Save expense"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
