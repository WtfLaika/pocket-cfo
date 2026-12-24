import { http } from "@/lib/api";
import {
  accountListSchema,
  accountSchema,
  budgetListSchema,
  budgetSchema,
  insightsSchema,
  recurringListSchema,
  syncStatusResponseSchema,
  transactionPageSchema,
  transactionSchema,
  type ApiAccount,
} from "@/lib/api/schemas";

export type TransactionFilters = {
  category?: string;
  search?: string;
  accountId?: string;
  limit?: number;
  type?: "income" | "expense";
  /** Inclusive ISO bounds. */
  from?: string;
  to?: string;
};

export const fetchAccounts = () =>
  http.request("/v1/accounts", { schema: accountListSchema });

export const createAccount = (input: {
  name: string;
  bank: string;
  type: ApiAccount["type"];
}) =>
  http.request("/v1/accounts", {
    method: "POST",
    body: input,
    schema: accountSchema,
  });

export const fetchTransactions = (
  filters: TransactionFilters,
  cursor?: string,
) =>
  http.request("/v1/transactions", {
    query: { ...filters, cursor },
    schema: transactionPageSchema,
  });

export const fetchTransaction = (id: string) =>
  http.request(`/v1/transactions/${id}`, { schema: transactionSchema });

export const createTransaction = (input: {
  accountId: string;
  merchant: string;
  category: string;
  amountMinor: number;
  note?: string;
}) =>
  http.request("/v1/transactions", {
    method: "POST",
    body: input,
    schema: transactionSchema,
  });

export const deleteTransaction = (id: string) =>
  http.request(`/v1/transactions/${id}`, { method: "DELETE" });

/** Without `month` the API uses the current UTC month. */
export const fetchBudgets = (month?: string) =>
  http.request("/v1/budgets", { query: { month }, schema: budgetListSchema });

export const createBudget = (input: { category: string; limitMinor: number }) =>
  http.request("/v1/budgets", {
    method: "POST",
    body: input,
    schema: budgetSchema,
  });

export const updateBudget = (id: string, input: { limitMinor: number }) =>
  http.request(`/v1/budgets/${id}`, {
    method: "PATCH",
    body: input,
    schema: budgetSchema,
  });

export const deleteBudget = (id: string) =>
  http.request(`/v1/budgets/${id}`, { method: "DELETE" });

export const fetchRecurring = () =>
  http.request("/v1/recurring", { schema: recurringListSchema });

export const fetchInsights = (days: number) =>
  http.request("/v1/insights/summary", {
    query: { days },
    schema: insightsSchema,
  });

export const fetchSyncStatus = () =>
  http.request("/v1/sync/status", { schema: syncStatusResponseSchema });

export const requestSync = () => http.request("/v1/sync", { method: "POST" });
