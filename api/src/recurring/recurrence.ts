import { addMonthsUtc, DAY_MS } from '../common/dates.js';
import type { RecurringCadence } from '../generated/prisma/client.js';

const MONTHS_PER_STEP = {
  MONTHLY: 1,
  QUARTERLY: 3,
  YEARLY: 12,
} as const;

const DAYS_PER_STEP = { WEEKLY: 7, BIWEEKLY: 14 } as const;

/**
 * The `index`-th due date of a schedule (0 is the anchor itself).
 *
 * Every date is computed from the anchor rather than from the previous date,
 * so a payment due on the 31st goes Jan 31, Feb 28, Mar 31 and does not get
 * stuck on the 28th.
 */
export function occurrenceAt(
  anchor: Date,
  cadence: RecurringCadence,
  index: number,
): Date {
  if (cadence in DAYS_PER_STEP) {
    const days = DAYS_PER_STEP[cadence as keyof typeof DAYS_PER_STEP];
    return new Date(anchor.getTime() + index * days * DAY_MS);
  }
  const months = MONTHS_PER_STEP[cadence as keyof typeof MONTHS_PER_STEP];
  return addMonthsUtc(anchor, index * months);
}

/** The first due date strictly after `after` (the anchor itself when `after` is earlier). */
export function nextOccurrenceAfter(
  anchor: Date,
  cadence: RecurringCadence,
  after: Date,
): Date {
  if (after < anchor) return anchor;

  let index: number;
  if (cadence in DAYS_PER_STEP) {
    const days = DAYS_PER_STEP[cadence as keyof typeof DAYS_PER_STEP];
    index = Math.floor((after.getTime() - anchor.getTime()) / (days * DAY_MS));
  } else {
    const months = MONTHS_PER_STEP[cadence as keyof typeof MONTHS_PER_STEP];
    const elapsed =
      (after.getUTCFullYear() - anchor.getUTCFullYear()) * 12 +
      (after.getUTCMonth() - anchor.getUTCMonth());
    index = Math.max(0, Math.floor(elapsed / months) - 1);
  }
  // Month lengths make the estimate off by at most a step; settle it exactly.
  while (occurrenceAt(anchor, cadence, index) <= after) index += 1;
  return occurrenceAt(anchor, cadence, index);
}

/** UTC midnight of the day containing `date`. */
export function startOfUtcDay(date: Date): Date {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
}
