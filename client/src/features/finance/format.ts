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

  if (minutes === 0) return t("relativeTime.now", { lng });
  if (minutes < 60) return t("relativeTime.minutesAgo", { lng, count: minutes });
  if (minutes < 60 * 24) {
    return t("relativeTime.hoursAgo", { lng, count: Math.floor(minutes / 60) });
  }
  return t("relativeTime.daysAgo", { lng, count: Math.floor(minutes / (60 * 24)) });
}

export function formatShortDate(value: string, locale: string) {
  return new Intl.DateTimeFormat(locale, {
    month: "short",
    day: "numeric",
  }).format(new Date(value));
}

/** Date-only values from the API are UTC midnight; show that calendar day, not the device's. */
export function formatShortDateUtc(value: string, locale: string) {
  return new Intl.DateTimeFormat(locale, {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(value));
}

/** `YYYY-MM-DD` of the calendar day a picker shows (its local year, month and day). */
export function toDateOnly(date: Date) {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** A local-time Date on the same calendar day as a UTC date-only value, for date pickers. */
export function fromDateOnly(value: string) {
  const utc = new Date(value);
  return new Date(utc.getUTCFullYear(), utc.getUTCMonth(), utc.getUTCDate());
}

/** Whole days from today (UTC) until a UTC date-only value; negative once it has passed. */
export function daysUntilUtc(value: string, now = new Date()) {
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Math.round((new Date(value).getTime() - today) / 86_400_000);
}

const monthsPerPayment: Record<string, number> = {
  weekly: 52 / 12,
  biweekly: 26 / 12,
  monthly: 1,
  quarterly: 1 / 3,
  yearly: 1 / 12,
};

/** What a payment of `amount` every `cadence` costs per month, on average. */
export function monthlyEquivalent(amount: number, cadence: string) {
  return amount * (monthsPerPayment[cadence] ?? 1);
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

/** "December 2026" for a `YYYY-MM` key; read in UTC so it matches the API's months. */
export function formatMonthYear(month: string, locale: string) {
  const [year, monthNumber] = month.split("-").map(Number);
  return new Intl.DateTimeFormat(locale, {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year ?? 1970, (monthNumber ?? 1) - 1, 1)));
}

/** A number for a text input: locale decimal separator, no thousands grouping. */
export function formatInputNumber(value: number, locale: string) {
  return new Intl.NumberFormat(locale, {
    useGrouping: false,
    maximumFractionDigits: 2,
  }).format(value);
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
  // Hermes on iOS has no formatToParts, so read the separators off a sample.
  const separators = new Intl.NumberFormat(locale).format(12345.6).match(/\D/g) ?? [];
  const decimalSeparator = separators.at(-1);
  const groupSeparator = separators.length > 1 ? separators[0] : undefined;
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
