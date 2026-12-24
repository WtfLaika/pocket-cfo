export const RECURRING_QUEUE = 'recurring';

export const RecurringJob = {
  RunDue: 'recurring-run-due',
} as const;

/** Most occurrences posted for one payment in a single run; the rest follow on the next tick. */
export const MAX_CATCH_UP = 12;
