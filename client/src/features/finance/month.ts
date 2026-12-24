/** A calendar month as `YYYY-MM`, always in UTC (the API computes budget spend per UTC month). */
export type MonthKey = string;

export function currentMonthUtc(now = new Date()): MonthKey {
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
}

function parseMonth(month: MonthKey): { year: number; monthIndex: number } {
  const [year, monthNumber] = month.split("-").map(Number);
  return { year: year ?? 1970, monthIndex: (monthNumber ?? 1) - 1 };
}

export function shiftMonth(month: MonthKey, delta: number): MonthKey {
  const { year, monthIndex } = parseMonth(month);
  return currentMonthUtc(new Date(Date.UTC(year, monthIndex + delta, 1)));
}

export function isValidMonth(value: string | undefined): value is MonthKey {
  return value !== undefined && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

/**
 * Bounds for the transactions API. Its `to` is inclusive, so the range ends one
 * millisecond before the next month starts.
 */
export function monthRangeIso(month: MonthKey): { from: string; to: string } {
  const { year, monthIndex } = parseMonth(month);
  const start = Date.UTC(year, monthIndex, 1);
  const end = Date.UTC(year, monthIndex + 1, 1);
  return {
    from: new Date(start).toISOString(),
    to: new Date(end - 1).toISOString(),
  };
}
