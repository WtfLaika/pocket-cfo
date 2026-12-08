import type { TFunction } from "i18next";

import type {
  AccountType,
  CurrencyCode,
  TransactionCategory,
} from "@/features/finance/types";

const categoryKeys: Record<
  TransactionCategory | "All",
  `categories.${TransactionCategory | "All"}`
> = {
  All: "categories.All",
  Groceries: "categories.Groceries",
  Subscriptions: "categories.Subscriptions",
  Income: "categories.Income",
  Dining: "categories.Dining",
  Transport: "categories.Transport",
  Utilities: "categories.Utilities",
  Software: "categories.Software",
  Health: "categories.Health",
};

const accountTypeKeys: Record<AccountType, `accountTypes.${AccountType}`> = {
  Checking: "accountTypes.Checking",
  Savings: "accountTypes.Savings",
  Credit: "accountTypes.Credit",
  Investment: "accountTypes.Investment",
};

const currencyKeys: Record<CurrencyCode, `currencies.${CurrencyCode}`> = {
  USD: "currencies.USD",
  EUR: "currencies.EUR",
  GBP: "currencies.GBP",
  JPY: "currencies.JPY",
};

export function translateCategory(
  t: TFunction<"translation">,
  category: TransactionCategory | "All",
) {
  return t(categoryKeys[category]);
}

export function translateAccountType(
  t: TFunction<"translation">,
  accountType: AccountType,
) {
  return t(accountTypeKeys[accountType]);
}

export function translateCurrency(
  t: TFunction<"translation">,
  currency: CurrencyCode,
) {
  return t(currencyKeys[currency]);
}