import { z } from 'zod';

import { categorySchema, minorAmountSchema } from '../common/finance.js';

export const cadenceSchema = z.enum([
  'WEEKLY',
  'BIWEEKLY',
  'MONTHLY',
  'QUARTERLY',
  'YEARLY',
]);

/** `YYYY-MM-DD`, read as a UTC calendar day. */
export const dateOnly = z.iso
  .date()
  .transform((value) => new Date(`${value}T00:00:00.000Z`));

const amountSchema = minorAmountSchema.refine(
  (value) => value !== 0,
  'Amount must not be zero',
);

export const createRecurringSchema = z.object({
  accountId: z.uuid(),
  merchant: z.string().trim().min(1).max(120),
  category: categorySchema,
  /** Negative for a payment, positive for income. */
  amountMinor: amountSchema,
  cadence: cadenceSchema,
  /** First due date. */
  startDate: dateOnly,
});
export type CreateRecurringDto = z.infer<typeof createRecurringSchema>;

export const updateRecurringSchema = z
  .object({
    accountId: z.uuid(),
    merchant: z.string().trim().min(1).max(120),
    category: categorySchema,
    amountMinor: amountSchema,
    /** Changing the cadence or the next date restarts the schedule from that date. */
    cadence: cadenceSchema,
    nextDate: dateOnly,
  })
  .partial()
  .strict()
  .refine(
    (value) => Object.keys(value).length > 0,
    'At least one field is required',
  );
export type UpdateRecurringDto = z.infer<typeof updateRecurringSchema>;
