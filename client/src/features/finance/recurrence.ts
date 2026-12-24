import type { RecurringCadence } from "./types";

const MONTHS: Partial<Record<RecurringCadence, number>> = {
  monthly: 1,
  quarterly: 3,
  yearly: 12,
};
const DAYS: Partial<Record<RecurringCadence, number>> = { weekly: 7, biweekly: 14 };

/**
 * The day one `cadence` step after `from` (local time, time of day dropped).
 * A month step lands on the last day of a shorter month: Jan 31 + 1 month = Feb 28.
 */
export function addCadence(from: Date, cadence: RecurringCadence): Date {
  const days = DAYS[cadence];
  if (days !== undefined) {
    return new Date(from.getFullYear(), from.getMonth(), from.getDate() + days);
  }
  const target = new Date(
    from.getFullYear(),
    from.getMonth() + (MONTHS[cadence] ?? 1),
    1,
  );
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(from.getDate(), lastDay));
  return target;
}
