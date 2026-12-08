import { z } from 'zod';

import {
  accountColorSchema,
  accountTypeSchema,
  minorAmountSchema,
} from '../common/finance.js';

export const createAccountSchema = z.object({
  name: z.string().trim().min(1).max(80),
  bank: z.string().trim().min(1).max(80),
  type: accountTypeSchema,
  color: accountColorSchema.default('ACCENT'),
  balanceMinor: minorAmountSchema.default(0),
});
export type CreateAccountDto = z.infer<typeof createAccountSchema>;

export const updateAccountSchema = createAccountSchema
  .pick({ name: true, bank: true, color: true })
  .partial()
  .strict();
export type UpdateAccountDto = z.infer<typeof updateAccountSchema>;
