import { z } from 'zod';

import { currencySchema, localeSchema } from '../users/users.schemas.js';

const email = z.string().trim().toLowerCase().pipe(z.email().max(254));

export const registerSchema = z.object({
  email,
  password: z
    .string()
    .min(12, 'Password must be at least 12 characters')
    .max(128),
  displayName: z.string().trim().min(1).max(80),
  currency: currencySchema.optional(),
  locale: localeSchema.optional(),
});
export type RegisterDto = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email,
  // Not length-checked on purpose so older, shorter passwords can still sign in.
  password: z.string().min(1).max(128),
});
export type LoginDto = z.infer<typeof loginSchema>;

export const googleLoginSchema = z.object({
  idToken: z.string().min(20),
  /** Set by the sign-up screen. Sign-in alone answers 404 for an unknown user. */
  createAccount: z.boolean().default(false),
});
export type GoogleLoginDto = z.infer<typeof googleLoginSchema>;

export const refreshSchema = z.object({
  refreshToken: z.string().min(20).max(512),
});
export type RefreshDto = z.infer<typeof refreshSchema>;
