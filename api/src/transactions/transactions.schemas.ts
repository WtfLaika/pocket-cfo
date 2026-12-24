import { z } from 'zod';

import {
  categorySchema,
  isoDateTime,
  minorAmountSchema,
} from '../common/finance.js';
import { cadenceSchema, dateOnly } from '../recurring/recurring.schemas.js';

const amountSchema = minorAmountSchema.refine(
  (value) => value !== 0,
  'Amount must not be zero',
);

export const createTransactionSchema = z.object({
  accountId: z.uuid(),
  merchant: z.string().trim().min(1).max(120),
  category: categorySchema,
  /** Negative for spending, positive for income. */
  amountMinor: amountSchema,
  occurredAt: isoDateTime.optional(),
  note: z.string().trim().max(500).optional(),
  isRecurring: z.boolean().default(false),
  /**
   * Also schedule this payment to repeat. The transaction is recorded now;
   * `nextDate` (`YYYY-MM-DD`) is when the schedule posts the next one.
   */
  recurring: z
    .object({ cadence: cadenceSchema, nextDate: dateOnly })
    .optional(),
});
export type CreateTransactionDto = z.infer<typeof createTransactionSchema>;

export const updateTransactionSchema = z
  .object({
    accountId: z.uuid(),
    merchant: z.string().trim().min(1).max(120),
    category: categorySchema,
    amountMinor: amountSchema,
    occurredAt: isoDateTime,
    note: z.string().trim().max(500).nullable(),
    isRecurring: z.boolean(),
  })
  .partial()
  .strict()
  .refine(
    (value) => Object.keys(value).length > 0,
    'At least one field is required',
  );
export type UpdateTransactionDto = z.infer<typeof updateTransactionSchema>;

export const listTransactionsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(30),
  cursor: z.string().max(300).optional(),
  category: categorySchema.optional(),
  accountId: z.uuid().optional(),
  type: z.enum(['income', 'expense']).optional(),
  search: z.string().trim().min(1).max(80).optional(),
  from: isoDateTime.optional(),
  to: isoDateTime.optional(),
});
export type ListTransactionsQuery = z.infer<typeof listTransactionsQuerySchema>;
