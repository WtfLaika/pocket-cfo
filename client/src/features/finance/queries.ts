import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { useCallback, useState } from "react";

import { selectCurrency, useAuthStore } from "@/features/auth/auth-store";
import type {
  ApiAccount,
  ApiBudget,
  ApiInsights,
  ApiRecurring,
  ApiSyncStatus,
  ApiTransaction,
} from "@/lib/api/schemas";

import * as api from "./api";
import { currentMonthUtc } from "./month";
import {
  majorToMinor,
  toAccount,
  toApiCadence,
  toApiCategory,
  toBudget,
  toInsights,
  toRecurring,
  toSyncItems,
  toTransaction,
} from "./mappers";
import type { RecurringCadence, TransactionCategory } from "./types";

// The cache stores the wire format (integer minor units); `select` maps it for
// the UI, so a currency change re-maps without refetching.
const keys = {
  accounts: ["accounts"] as const,
  transactions: ["transactions"] as const,
  transaction: (id: string) => ["transactions", "detail", id] as const,
  budgets: ["budgets"] as const,
  recurring: ["recurring"] as const,
  insights: (days: number) => ["insights", days] as const,
  sync: ["sync"] as const,
};

export function invalidateFinance(queryClient: QueryClient) {
  return Promise.all(
    ["accounts", "transactions", "budgets", "recurring", "insights", "sync"].map(
      (key) => queryClient.invalidateQueries({ queryKey: [key] }),
    ),
  );
}

export function useAccounts() {
  return useQuery({
    queryKey: keys.accounts,
    queryFn: api.fetchAccounts,
    select: (response) => response.data.map(toAccount),
  });
}

export function useTransactions(
  filters: api.TransactionFilters = {},
  { enabled = true }: { enabled?: boolean } = {},
) {
  const currency = useAuthStore(selectCurrency);
  return useInfiniteQuery({
    enabled,
    queryKey: [...keys.transactions, "list", filters] as const,
    queryFn: ({ pageParam }) => api.fetchTransactions(filters, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    select: useCallback(
      (data: { pages: { data: ApiTransaction[] }[] }) =>
        data.pages.flatMap((page) =>
          page.data.map((item) => toTransaction(item, currency)),
        ),
      [currency],
    ),
  });
}

export function useRecentTransactions(limit = 4) {
  const currency = useAuthStore(selectCurrency);
  return useQuery({
    queryKey: [...keys.transactions, "recent", limit] as const,
    queryFn: () => api.fetchTransactions({ limit }),
    select: useCallback(
      (page: { data: ApiTransaction[] }) =>
        page.data.map((item) => toTransaction(item, currency)),
      [currency],
    ),
  });
}

export function useTransaction(id: string) {
  const currency = useAuthStore(selectCurrency);
  return useQuery({
    queryKey: keys.transaction(id),
    queryFn: () => api.fetchTransaction(id),
    select: useCallback(
      (item: ApiTransaction) => toTransaction(item, currency),
      [currency],
    ),
  });
}

/** Budgets with spend for `month` (`YYYY-MM`, UTC); the current month by default. */
export function useBudgets(month?: string) {
  const currency = useAuthStore(selectCurrency);
  return useQuery({
    queryKey: [...keys.budgets, month ?? currentMonthUtc()] as const,
    queryFn: () => api.fetchBudgets(month),
    select: useCallback(
      (response: { data: ApiBudget[] }) =>
        response.data.map((item) => toBudget(item, currency)),
      [currency],
    ),
  });
}

export function useRecurring() {
  const currency = useAuthStore(selectCurrency);
  return useQuery({
    queryKey: keys.recurring,
    queryFn: api.fetchRecurring,
    select: useCallback(
      (response: { data: ApiRecurring[] }) =>
        response.data.map((item) => toRecurring(item, currency)),
      [currency],
    ),
  });
}

export function useInsights(days = 30) {
  const currency = useAuthStore(selectCurrency);
  return useQuery({
    queryKey: keys.insights(days),
    queryFn: () => api.fetchInsights(days),
    select: useCallback(
      (summary: ApiInsights) => toInsights(summary, currency),
      [currency],
    ),
  });
}

export function useSyncStatus() {
  return useQuery({
    queryKey: keys.sync,
    queryFn: api.fetchSyncStatus,
    // Poll only while the worker is busy; realtime events cover the rest.
    refetchInterval: (query) =>
      query.state.data?.overall === "PENDING" ? 2_000 : false,
    select: (status: ApiSyncStatus) => ({
      overall: status.overall,
      items: toSyncItems(status),
    }),
  });
}

export function useSyncAll() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: api.requestSync,
    onSuccess: () => invalidateFinance(queryClient),
  });
}

export function useCreateTransaction() {
  const queryClient = useQueryClient();
  const currency = useAuthStore(selectCurrency);
  return useMutation({
    mutationFn: (input: {
      accountId: string;
      merchant: string;
      category: TransactionCategory;
      /** Signed major units: negative for spending. */
      amount: number;
      /** Also schedule the payment; the next one posts on `nextDate` (`YYYY-MM-DD`). */
      recurring?: { cadence: RecurringCadence; nextDate: string };
    }) =>
      api.createTransaction({
        accountId: input.accountId,
        merchant: input.merchant,
        category: toApiCategory(input.category),
        amountMinor: majorToMinor(input.amount, currency),
        recurring: input.recurring && {
          cadence: toApiCadence(input.recurring.cadence),
          nextDate: input.recurring.nextDate,
        },
      }),
    onSuccess: () => invalidateFinance(queryClient),
  });
}

export function useUpdateTransaction() {
  const queryClient = useQueryClient();
  const currency = useAuthStore(selectCurrency);
  return useMutation({
    mutationFn: (input: {
      id: string;
      accountId: string;
      merchant: string;
      category: TransactionCategory;
      /** Signed major units: negative for spending. */
      amount: number;
    }) =>
      api.updateTransaction(input.id, {
        accountId: input.accountId,
        merchant: input.merchant,
        category: toApiCategory(input.category),
        amountMinor: majorToMinor(input.amount, currency),
      }),
    onSuccess: (_data, input) => {
      queryClient.removeQueries({ queryKey: keys.transaction(input.id) });
      return invalidateFinance(queryClient);
    },
  });
}

export function useDeleteTransaction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.deleteTransaction(id),
    onSuccess: (_data, id) => {
      queryClient.removeQueries({ queryKey: keys.transaction(id) });
      return invalidateFinance(queryClient);
    },
  });
}

export function useCreateBudget() {
  const queryClient = useQueryClient();
  const currency = useAuthStore(selectCurrency);
  return useMutation({
    mutationFn: (input: {
      category: TransactionCategory;
      /** Monthly limit in major units. */
      limit: number;
    }) =>
      api.createBudget({
        category: toApiCategory(input.category),
        limitMinor: majorToMinor(input.limit, currency),
      }),
    onSuccess: () => invalidateFinance(queryClient),
  });
}

export function useUpdateBudget() {
  const queryClient = useQueryClient();
  const currency = useAuthStore(selectCurrency);
  return useMutation({
    mutationFn: (input: { id: string; limit: number }) =>
      api.updateBudget(input.id, {
        limitMinor: majorToMinor(input.limit, currency),
      }),
    onSuccess: () => invalidateFinance(queryClient),
  });
}

export function useDeleteBudget() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.deleteBudget(id),
    onSuccess: () => invalidateFinance(queryClient),
  });
}

export function useCreateRecurring() {
  const queryClient = useQueryClient();
  const currency = useAuthStore(selectCurrency);
  return useMutation({
    mutationFn: (input: {
      accountId: string;
      merchant: string;
      category: TransactionCategory;
      /** Signed, in major units: negative for a payment, positive for income. */
      amount: number;
      cadence: RecurringCadence;
      /** First due date, `YYYY-MM-DD`. */
      startDate: string;
    }) =>
      api.createRecurring({
        accountId: input.accountId,
        merchant: input.merchant,
        category: toApiCategory(input.category),
        amountMinor: majorToMinor(input.amount, currency),
        cadence: toApiCadence(input.cadence),
        startDate: input.startDate,
      }),
    onSuccess: () => invalidateFinance(queryClient),
  });
}

export function useUpdateRecurring() {
  const queryClient = useQueryClient();
  const currency = useAuthStore(selectCurrency);
  return useMutation({
    mutationFn: (input: {
      id: string;
      accountId?: string;
      merchant?: string;
      category?: TransactionCategory;
      /** Signed, in major units. */
      amount?: number;
      /** Changing the cadence or the next date restarts the schedule from that date. */
      cadence?: RecurringCadence;
      /** `YYYY-MM-DD` */
      nextDate?: string;
    }) =>
      api.updateRecurring(input.id, {
        accountId: input.accountId,
        merchant: input.merchant,
        category: input.category && toApiCategory(input.category),
        amountMinor:
          input.amount === undefined
            ? undefined
            : majorToMinor(input.amount, currency),
        cadence: input.cadence && toApiCadence(input.cadence),
        nextDate: input.nextDate,
      }),
    onSuccess: () => invalidateFinance(queryClient),
  });
}

export function useSkipRecurring() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.skipRecurring(id),
    onSuccess: () => invalidateFinance(queryClient),
  });
}

export function useDeleteRecurring() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.deleteRecurring(id),
    onSuccess: () => invalidateFinance(queryClient),
  });
}

export function useCreateAccount() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      name: string;
      bank: string;
      type: ApiAccount["type"];
    }) => api.createAccount(input),
    onSuccess: () => invalidateFinance(queryClient),
  });
}

/** Pull-to-refresh: refetches every active finance query. */
export function useRefresh() {
  const queryClient = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await invalidateFinance(queryClient);
    } finally {
      setRefreshing(false);
    }
  }, [queryClient]);
  return { refreshing, onRefresh };
}
