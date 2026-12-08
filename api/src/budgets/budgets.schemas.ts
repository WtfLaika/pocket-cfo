import { z } from 'zod';

import { categorySchema } from '../common/finance.js';

const limitSchema = z.number().int().safe().positive();

export const createBudgetSchema = z.object({
  category: categorySchema.exclude(['INCOME']),
  limitMinor: limitSchema,
});
export type CreateBudgetDto = z.infer<typeof createBudgetSchema>;

export const updateBudgetSchema = z
  .object({ limitMinor: limitSchema })
  .strict();
export type UpdateBudgetDto = z.infer<typeof updateBudgetSchema>;

export const budgetsQuerySchema = z.object({
  /** `YYYY-MM`, UTC. Defaults to the current month. */
  month: z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Expected YYYY-MM')
    .optional(),
});
export type BudgetsQuery = z.infer<typeof budgetsQuerySchema>;
