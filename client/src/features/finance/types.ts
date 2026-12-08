export type CurrencyCode = "USD" | "EUR" | "GBP" | "JPY";

export type TransactionCategory =
  | "Groceries"
  | "Subscriptions"
  | "Income"
  | "Dining"
  | "Transport"
  | "Utilities"
  | "Software"
  | "Health";

export type AccountType = "Checking" | "Savings" | "Credit" | "Investment";
export type AccountColor = "accent" | "info" | "warning" | "brand";

export type SyncState = "SYNCED" | "PENDING" | "FAILED";

export type Account = {
  id: string;
  name: string;
  bank: string;
  type: AccountType;
  /** Major units (e.g. dollars), converted from the API's minor units. */
  balance: number;
  currency: CurrencyCode;
  syncStatus: SyncState;
  lastSyncedAt: string | null;
  color: AccountColor;
};

export type Transaction = {
  id: string;
  merchant: string;
  category: TransactionCategory;
  amount: number;
  occurredAt: string;
  accountId: string;
  note?: string;
  recurring?: boolean;
};

export type Budget = {
  id: string;
  category: TransactionCategory;
  limit: number;
  spent: number;
};

export type RecurringPayment = {
  id: string;
  merchant: string;
  amount: number;
  cadence: "monthly";
  direction: "inflow" | "outflow";
  nextDate: string;
  category: TransactionCategory;
  priceChange?: number;
};

export type SyncDetail =
  | "newTransactions"
  | "balanceUpdated"
  | "awaiting"
  | "connectionError";

export type SyncItem = {
  accountId: string;
  label: string;
  state: SyncState;
  detail: SyncDetail | null;
  count: number;
  lastSyncedAt: string | null;
};

export type Insights = {
  income: number;
  outflow: number;
  net: number;
  incomeChangePercent: number | null;
  outflowChangePercent: number | null;
  periodStart: string;
  periodEnd: string;
  trend: number[];
  topCategories: {
    category: TransactionCategory;
    spent: number;
    sharePercent: number;
  }[];
};
