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
import {
  majorToMinor,
  toAccount,
  toApiCategory,
  toBudget,
  toInsights,
  toRecurring,
  toSyncItems,
  toTransaction,
} from "./mappers";
import type { TransactionCategory } from "./types";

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

export function useTransactions(filters: api.TransactionFilters = {}) {
  const currency = useAuthStore(selectCurrency);
  return useInfiniteQuery({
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

export function useBudgets() {
  const currency = useAuthStore(selectCurrency);
  return useQuery({
    queryKey: keys.budgets,
    queryFn: api.fetchBudgets,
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
    }) =>
      api.createTransaction({
        accountId: input.accountId,
        merchant: input.merchant,
        category: toApiCategory(input.category),
        amountMinor: majorToMinor(input.amount, currency),
      }),
    onSuccess: () => invalidateFinance(queryClient),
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
