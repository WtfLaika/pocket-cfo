import type {
  CurrencyCode,
  RecurringCadence,
  TransactionCategory,
} from "@/features/finance/types";

export const tabBarLabelStyle = {
  fontFamily: "monospace",
  fontSize: 10,
  marginBottom: 7,
};

export const spendingTrendHeights = [
  42, 58, 46, 68, 54, 77, 63, 86, 71, 64, 78, 52,
];

export const transactionCategories: (TransactionCategory | "All")[] = [
  "All",
  "Groceries",
  "Dining",
  "Subscriptions",
  "Income",
  "Transport",
];

/** Categories a budget can be set for (the API rejects Income). */
export const budgetCategories: TransactionCategory[] = [
  "Groceries",
  "Dining",
  "Transport",
  "Subscriptions",
  "Utilities",
  "Software",
  "Health",
];

/** Categories for a transaction or a recurring payment: every budget category, plus Income. */
export const paymentCategories: TransactionCategory[] = [
  ...budgetCategories,
  "Income",
];

export const recurringCadences: RecurringCadence[] = [
  "weekly",
  "biweekly",
  "monthly",
  "quarterly",
  "yearly",
];

export const onboardingCurrencies: {
  code: CurrencyCode;
  symbol: string;
}[] = [
  { code: "USD", symbol: "$" },
  { code: "EUR", symbol: "€" },
  { code: "GBP", symbol: "£" },
  { code: "JPY", symbol: "¥" },
];

export const onboardingSteps = [0, 1, 2, 3];

type SyncEvent =
  | {
      label: string;
      detail: "newTransactions";
      count: number;
      state: "SYNCED";
    }
  | {
      label: string;
      detail: "balanceUpdated" | "awaiting" | "connectionError";
      state: "SYNCED" | "PENDING" | "FAILED";
    };

export const syncEvents: SyncEvent[] = [
  {
    label: "Chase Total Checking",
    detail: "newTransactions",
    count: 3,
    state: "SYNCED",
  },
  {
    label: "Ally Online Savings",
    detail: "balanceUpdated",
    state: "SYNCED",
  },
  { label: "Amex Gold Card", detail: "awaiting", state: "PENDING" },
  {
    label: "Fidelity Brokerage",
    detail: "connectionError",
    state: "FAILED",
  },
];
