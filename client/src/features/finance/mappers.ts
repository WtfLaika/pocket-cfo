import { Decimal } from "decimal.js";

import type {
  ApiAccount,
  ApiBudget,
  ApiInsights,
  ApiRecurring,
  ApiSyncStatus,
  ApiTransaction,
} from "@/lib/api/schemas";

import type {
  Account,
  AccountColor,
  AccountType,
  Budget,
  CurrencyCode,
  Insights,
  RecurringCadence,
  RecurringPayment,
  SyncDetail,
  SyncItem,
  Transaction,
  TransactionCategory,
} from "./types";

/** ISO 4217 minor-unit exponent (mirrors api/src/common/money). */
function exponent(currency: CurrencyCode) {
  return currency === "JPY" ? 0 : 2;
}

export function minorToMajor(minor: number, currency: CurrencyCode) {
  return new Decimal(minor).div(new Decimal(10).pow(exponent(currency))).toNumber();
}

/** Parsed user input -> integer minor units, rounded half-up without float drift. */
export function majorToMinor(major: number, currency: CurrencyCode) {
  return new Decimal(major)
    .times(new Decimal(10).pow(exponent(currency)))
    .toDecimalPlaces(0, Decimal.ROUND_HALF_UP)
    .toNumber();
}

const categoryFromApi: Record<ApiTransaction["category"], TransactionCategory> = {
  GROCERIES: "Groceries",
  SUBSCRIPTIONS: "Subscriptions",
  INCOME: "Income",
  DINING: "Dining",
  TRANSPORT: "Transport",
  UTILITIES: "Utilities",
  SOFTWARE: "Software",
  HEALTH: "Health",
};

export function toApiCategory(
  category: TransactionCategory,
): ApiTransaction["category"] {
  return category.toUpperCase() as ApiTransaction["category"];
}

const accountTypeFromApi: Record<ApiAccount["type"], AccountType> = {
  CHECKING: "Checking",
  SAVINGS: "Savings",
  CREDIT: "Credit",
  INVESTMENT: "Investment",
};

const accountColorFromApi: Record<ApiAccount["color"], AccountColor> = {
  ACCENT: "accent",
  INFO: "info",
  WARNING: "warning",
  BRAND: "brand",
};

export function toAccount(dto: ApiAccount): Account {
  return {
    id: dto.id,
    name: dto.name,
    bank: dto.bank,
    type: accountTypeFromApi[dto.type],
    balance: minorToMajor(dto.balanceMinor, dto.currency),
    currency: dto.currency,
    syncStatus: dto.syncStatus,
    lastSyncedAt: dto.lastSyncedAt,
    color: accountColorFromApi[dto.color],
  };
}

export function toTransaction(
  dto: ApiTransaction,
  currency: CurrencyCode,
): Transaction {
  return {
    id: dto.id,
    accountId: dto.accountId,
    merchant: dto.merchant,
    category: categoryFromApi[dto.category],
    amount: minorToMajor(dto.amountMinor, currency),
    occurredAt: dto.occurredAt,
    note: dto.note ?? undefined,
    recurring: dto.isRecurring,
  };
}

export function toBudget(dto: ApiBudget, currency: CurrencyCode): Budget {
  return {
    id: dto.id,
    category: categoryFromApi[dto.category],
    limit: minorToMajor(dto.limitMinor, currency),
    spent: minorToMajor(dto.spentMinor, currency),
  };
}

const cadenceFromApi: Record<ApiRecurring["cadence"], RecurringCadence> = {
  WEEKLY: "weekly",
  BIWEEKLY: "biweekly",
  MONTHLY: "monthly",
  QUARTERLY: "quarterly",
  YEARLY: "yearly",
};

export function toApiCadence(cadence: RecurringCadence): ApiRecurring["cadence"] {
  return cadence.toUpperCase() as ApiRecurring["cadence"];
}

export function toRecurring(
  dto: ApiRecurring,
  currency: CurrencyCode,
): RecurringPayment {
  return {
    id: dto.id,
    merchant: dto.merchant,
    amount: minorToMajor(dto.amountMinor, currency),
    cadence: cadenceFromApi[dto.cadence],
    direction: dto.direction,
    nextDate: dto.nextDate,
    category: categoryFromApi[dto.category],
    source: dto.source === "SCHEDULED" ? "scheduled" : "detected",
    accountId: dto.accountId,
    lastPostedAt: dto.lastPostedAt,
    // Only surface increases; the UI banner reads "price went up".
    priceChange:
      dto.priceChangeMinor && dto.priceChangeMinor > 0
        ? minorToMajor(dto.priceChangeMinor, currency)
        : undefined,
  };
}

const syncDetailFromApi: Record<
  NonNullable<ApiSyncStatus["data"][number]["detail"]>,
  SyncDetail
> = {
  NEW_TRANSACTIONS: "newTransactions",
  BALANCE_UPDATED: "balanceUpdated",
  AWAITING: "awaiting",
  CONNECTION_ERROR: "connectionError",
};

export function toSyncItems(dto: ApiSyncStatus): SyncItem[] {
  return dto.data.map((item) => ({
    accountId: item.accountId,
    label: item.label,
    state: item.state,
    detail: item.detail ? syncDetailFromApi[item.detail] : null,
    count: item.count ?? 0,
    lastSyncedAt: item.lastSyncedAt,
  }));
}

export function toInsights(dto: ApiInsights, currency: CurrencyCode): Insights {
  return {
    income: minorToMajor(dto.incomeMinor, currency),
    outflow: minorToMajor(dto.outflowMinor, currency),
    net: minorToMajor(dto.netMinor, currency),
    incomeChangePercent: dto.incomeChangePercent,
    outflowChangePercent: dto.outflowChangePercent,
    periodStart: dto.period.from,
    periodEnd: dto.period.to,
    trend: dto.trend.map((point) => minorToMajor(point.spendMinor, currency)),
    topCategories: dto.topCategories.map((row) => ({
      category: categoryFromApi[row.category],
      spent: minorToMajor(row.spentMinor, currency),
      sharePercent: row.sharePercent,
    })),
  };
}

/** Whole minutes since `iso`, for the relative "synced 2 min ago" labels. */
export function minutesSince(iso: string | null, now = Date.now()) {
  return iso === null ? null : Math.max(0, (now - new Date(iso).getTime()) / 60_000);
}
