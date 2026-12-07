import { useTranslation } from "react-i18next";

import { selectCurrency, useAuthStore } from "@/features/auth/auth-store";

import { formatMoney, formatSignedMoney } from "./format";

export function useMoneyFormatter() {
  const currency = useAuthStore(selectCurrency);
  const { i18n } = useTranslation();
  const locale = i18n.resolvedLanguage ?? i18n.language;

  return {
    formatMoney: (amount: number) => formatMoney(amount, currency, locale),
    formatSignedMoney: (amount: number) =>
      formatSignedMoney(amount, currency, locale),
  };
}
