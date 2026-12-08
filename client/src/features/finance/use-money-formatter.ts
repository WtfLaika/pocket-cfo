import { useTranslation } from "react-i18next";

import { selectCurrency, useAuthStore } from "@/features/auth/auth-store";

import { formatMoney, formatSignedMoney } from "./format";
import type { CurrencyCode } from "./types";

/** Formats in the profile currency, unless the amount carries its own. */
export function useMoneyFormatter(amountCurrency?: CurrencyCode) {
  const profileCurrency = useAuthStore(selectCurrency);
  const currency = amountCurrency ?? profileCurrency;
  const { i18n } = useTranslation();
  const locale = i18n.resolvedLanguage ?? i18n.language;

  return {
    formatMoney: (amount: number) => formatMoney(amount, currency, locale),
    formatSignedMoney: (amount: number) =>
      formatSignedMoney(amount, currency, locale),
  };
}
