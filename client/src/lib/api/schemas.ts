import { z } from "zod";

// Response contracts of the Pocket CFO API (see api/src/**/*.view.ts).
// Amounts are integer minor units; mappers convert them for the UI.

export const currencySchema = z.enum(["USD", "EUR", "GBP", "JPY"]);
export const categorySchema = z.enum([
  "GROCERIES",
  "SUBSCRIPTIONS",
  "INCOME",
  "DINING",
  "TRANSPORT",
  "UTILITIES",
  "SOFTWARE",
  "HEALTH",
]);
export const syncStatusSchema = z.enum(["SYNCED", "PENDING", "FAILED"]);

export const userSchema = z.object({
  id: z.string(),
  email: z.string(),
  displayName: z.string(),
  currency: currencySchema,
  locale: z.enum(["en", "es"]),
  onboardingCompleted: z.boolean(),
});
export type ApiUser = z.infer<typeof userSchema>;

export const tokenPairSchema = z.object({
  accessToken: z.string(),
  refreshToken: z.string(),
  expiresIn: z.number(),
});

export const authResultSchema = z.object({
  user: userSchema,
  tokens: tokenPairSchema,
});

export const accountSchema = z.object({
  id: z.string(),
  name: z.string(),
  bank: z.string(),
  type: z.enum(["CHECKING", "SAVINGS", "CREDIT", "INVESTMENT"]),
  color: z.enum(["ACCENT", "INFO", "WARNING", "BRAND"]),
  balanceMinor: z.number(),
  currency: currencySchema,
  syncStatus: syncStatusSchema,
  lastSyncedAt: z.string().nullable(),
  lastSyncError: z.string().nullable(),
});
export type ApiAccount = z.infer<typeof accountSchema>;
export const accountListSchema = z.object({ data: z.array(accountSchema) });

export const transactionSchema = z.object({
  id: z.string(),
  accountId: z.string(),
  merchant: z.string(),
  category: categorySchema,
  amountMinor: z.number(),
  occurredAt: z.string(),
  note: z.string().nullable(),
  isRecurring: z.boolean(),
});
export type ApiTransaction = z.infer<typeof transactionSchema>;
export const transactionPageSchema = z.object({
  data: z.array(transactionSchema),
  nextCursor: z.string().nullable(),
});

export const budgetSchema = z.object({
  id: z.string(),
  category: categorySchema,
  limitMinor: z.number(),
  spentMinor: z.number(),
});
export type ApiBudget = z.infer<typeof budgetSchema>;
export const budgetListSchema = z.object({
  month: z.string().optional(),
  data: z.array(budgetSchema),
});

export const recurringSchema = z.object({
  id: z.string(),
  merchant: z.string(),
  category: categorySchema,
  cadence: z.enum(["WEEKLY", "BIWEEKLY", "MONTHLY", "QUARTERLY", "YEARLY"]),
  amountMinor: z.number(),
  direction: z.enum(["inflow", "outflow"]),
  nextDate: z.string(),
  priceChangeMinor: z.number().nullable(),
  source: z.enum(["DETECTED", "SCHEDULED"]),
  accountId: z.string().nullable(),
  lastPostedAt: z.string().nullable(),
});
export type ApiRecurring = z.infer<typeof recurringSchema>;
export const recurringListSchema = z.object({ data: z.array(recurringSchema) });

export const insightsSchema = z.object({
  period: z.object({ from: z.string(), to: z.string() }),
  incomeMinor: z.number(),
  outflowMinor: z.number(),
  netMinor: z.number(),
  incomeChangePercent: z.number().nullable(),
  outflowChangePercent: z.number().nullable(),
  trend: z.array(
    z.object({ start: z.string(), end: z.string(), spendMinor: z.number() }),
  ),
  topCategories: z.array(
    z.object({
      category: categorySchema,
      spentMinor: z.number(),
      sharePercent: z.number(),
    }),
  ),
});
export type ApiInsights = z.infer<typeof insightsSchema>;

export const syncStatusResponseSchema = z.object({
  overall: syncStatusSchema,
  data: z.array(
    z.object({
      accountId: z.string(),
      label: z.string(),
      state: syncStatusSchema,
      detail: z
        .enum([
          "NEW_TRANSACTIONS",
          "BALANCE_UPDATED",
          "AWAITING",
          "CONNECTION_ERROR",
        ])
        .nullable(),
      count: z.number().nullable(),
      lastSyncedAt: z.string().nullable(),
      errorMessage: z.string().nullable(),
    }),
  ),
});
export type ApiSyncStatus = z.infer<typeof syncStatusResponseSchema>;
