import { t } from "i18next";

import type { CurrencyCode } from "./types";

export function formatMoney(
  amount: number,
  currency: CurrencyCode = "USD",
  locale = "en-US",
) {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
  }).format(amount);
}

export function formatSignedMoney(
  amount: number,
  currency: CurrencyCode = "USD",
  locale = "en-US",
) {
  const value = formatMoney(amount, currency, locale);
  return amount > 0 ? `+${value}` : value;
}

// Hermes does not ship Intl.RelativeTimeFormat, so relative times come from
// the i18n resources instead of the Intl API.
export function formatRelativeTime(minutesAgo: number, locale: string) {
  const minutes = Math.max(0, Math.round(minutesAgo));
  const lng = locale.split("-")[0];

  return minutes === 0
    ? t("relativeTime.now", { lng })
    : t("relativeTime.minutesAgo", { lng, count: minutes });
}

export function formatShortDate(value: string, locale: string) {
  return new Intl.DateTimeFormat(locale, {
    month: "short",
    day: "numeric",
  }).format(new Date(value));
}

export function formatLongDate(value: Date, locale: string) {
  return new Intl.DateTimeFormat(locale, {
    weekday: "long",
    month: "long",
    day: "numeric",
  }).format(value);
}

export function formatTime(value: string, locale: string) {
  return new Intl.DateTimeFormat(locale, {
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}

export function formatMonth(value: Date, locale: string) {
  return new Intl.DateTimeFormat(locale, { month: "long" }).format(value);
}

export function formatMonthShort(value: Date, locale: string) {
  return new Intl.DateTimeFormat(locale, { month: "short" }).format(value);
}

export function formatNumber(
  value: number,
  locale: string,
  maximumFractionDigits = 0,
) {
  return new Intl.NumberFormat(locale, { maximumFractionDigits }).format(value);
}

export function parseLocalizedNumber(value: string, locale: string) {
  const parts = new Intl.NumberFormat(locale).formatToParts(12345.6);
  const decimalSeparator = parts.find((part) => part.type === "decimal")?.value;
  const groupSeparator = parts.find((part) => part.type === "group")?.value;
  let normalized = value.trim();

  if (groupSeparator && normalized.includes(groupSeparator)) {
    if (!decimalSeparator || !normalized.includes(decimalSeparator)) {
      const segments = normalized.split(groupSeparator);
      if (segments.length !== 2 || segments[1].length === 3) {
        return NaN;
      }
      return Number(segments.join("."));
    }

    const decimalParts = normalized.split(decimalSeparator);
    const groups = decimalParts[0].split(groupSeparator);
    if (
      decimalParts.length !== 2 ||
      !/^[+-]?\d{1,3}$/.test(groups[0]) ||
      groups.slice(1).some((group) => !/^\d{3}$/.test(group)) ||
      decimalParts[1].includes(groupSeparator)
    ) {
      return NaN;
    }
    normalized = normalized.split(groupSeparator).join("");
  }
  if (decimalSeparator && decimalSeparator !== ".") {
    normalized = normalized.replace(decimalSeparator, ".");
  }

  return Number(normalized);
}

export function getInitials(value: string) {
  return value
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}
