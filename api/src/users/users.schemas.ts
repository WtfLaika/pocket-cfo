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

/**
 * Deleting an account cannot be undone, so a stolen access token is not enough:
 * the caller proves who they are again, with the account's password or with a
 * fresh Google ID token for the Google identity linked to it.
 */
export const deleteAccountSchema = z
  .object({
    password: z.string().min(1).max(128).optional(),
    idToken: z.string().min(20).optional(),
  })
  .strict()
  .refine(
    (value) => value.password !== undefined || value.idToken !== undefined,
    'Confirm with your password or with Google',
  );
export type DeleteAccountDto = z.infer<typeof deleteAccountSchema>;
