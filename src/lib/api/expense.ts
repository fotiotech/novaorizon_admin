// lib/api/expense.ts
import api from "@/lib/api";
import { isAxiosError } from "axios";

/** Admin expense ledger — /api/finance/expenses. */

export type ExpenseStatus = "pending" | "approved" | "rejected";

export interface ApiExpense {
  _id: string;
  category?: string | null;
  description?: string | null;
  amount?: number | null;
  date?: string | null;
  receipt?: string | null;
  status?: ExpenseStatus | string | null;
  createdAt?: string | null;
}

export interface ExpenseListResult {
  success: boolean;
  expenses: ApiExpense[];
  total: number;
  page: number;
  pages: number;
  error?: string;
}

export interface ExpenseActionResult {
  success: boolean;
  expense?: ApiExpense;
  error?: string;
}

export interface ExpenseInput {
  category?: string;
  description: string;
  amount: number;
  date?: string;
  receipt?: string | null;
  status?: ExpenseStatus;
}

function errorMessage(err: unknown, fallback: string): string {
  if (isAxiosError(err)) {
    const data = err.response?.data as
      | { error?: string; message?: string; errors?: Record<string, string[]> }
      | undefined;
    if (data?.errors) {
      const flat = Object.entries(data.errors)
        .flatMap(([field, messages]) =>
          Array.isArray(messages) ? messages.map((m) => `${field}: ${m}`) : [],
        )
        .join("; ");
      if (flat) return flat;
    }
    return data?.error || data?.message || err.message || fallback;
  }
  return err instanceof Error ? err.message : fallback;
}

export async function listExpenses(
  options: { page?: number; limit?: number; status?: string; search?: string } = {},
): Promise<ExpenseListResult> {
  const { page = 1, limit = 20, status, search } = options;
  try {
    const res = await api.get<{
      data: { expenses?: ApiExpense[]; total?: number; page?: number; pages?: number };
    }>("/finance/expenses", {
      params: { page, limit, status: status || undefined, search: search?.trim() || undefined },
    });
    const data = res.data?.data;
    return {
      success: true,
      expenses: data?.expenses ?? [],
      total: data?.total ?? 0,
      page: data?.page ?? page,
      pages: data?.pages ?? 0,
    };
  } catch (err) {
    return { success: false, expenses: [], total: 0, page, pages: 0, error: errorMessage(err, "Unable to load expenses.") };
  }
}

export async function createExpense(input: ExpenseInput): Promise<ExpenseActionResult> {
  try {
    const res = await api.post<{ success: boolean; data: ApiExpense }>("/finance/expenses", input);
    return { success: true, expense: res.data.data };
  } catch (err) {
    return { success: false, error: errorMessage(err, "Unable to create the expense.") };
  }
}

export async function updateExpense(
  id: string,
  input: Partial<ExpenseInput>,
): Promise<ExpenseActionResult> {
  try {
    const res = await api.patch<{ success: boolean; data: ApiExpense }>(
      `/finance/expenses/${encodeURIComponent(id)}`,
      input,
    );
    return { success: true, expense: res.data.data };
  } catch (err) {
    return { success: false, error: errorMessage(err, "Unable to update the expense.") };
  }
}

export async function deleteExpense(id: string): Promise<{ success: boolean; error?: string }> {
  try {
    await api.delete(`/finance/expenses/${encodeURIComponent(id)}`);
    return { success: true };
  } catch (err) {
    return { success: false, error: errorMessage(err, "Unable to delete the expense.") };
  }
}
