import { z } from 'zod';

export const currencySchema = z.enum(['USD', 'EUR', 'GBP', 'JPY']);
export const localeSchema = z.enum(['en', 'es']);

export const updateProfileSchema = z
  .object({
    displayName: z.string().trim().min(1).max(80),
    currency: currencySchema,
    locale: localeSchema,
    onboardingCompleted: z.boolean(),
  })
  .partial()
  .strict();

export type UpdateProfileDto = z.infer<typeof updateProfileSchema>;
