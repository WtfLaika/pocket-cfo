import { z } from 'zod';

const csv = z
  .string()
  .default('')
  .transform((value) =>
    value
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean),
  );

export const envSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  LOG_LEVEL: z
    .enum(['fatal', 'error', 'warn', 'log', 'debug', 'verbose'])
    .default('log'),

  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().min(1),

  JWT_ACCESS_SECRET: z
    .string()
    .min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
  JWT_ACCESS_TTL: z.string().default('15m'),
  JWT_ISSUER: z.string().default('pocket-cfo-api'),
  JWT_AUDIENCE: z.string().default('pocket-cfo-mobile'),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(365).default(30),

  GOOGLE_CLIENT_IDS: csv,
  CORS_ORIGINS: csv,

  /** Express `trust proxy` value (hop count, "loopback", CIDR...). Unset when not behind a proxy. */
  TRUST_PROXY: z.string().optional(),

  /** Rate limiting can be switched off for automated tests only. */
  THROTTLE_ENABLED: z
    .enum(['true', 'false'])
    .default('true')
    .transform((value) => value === 'true'),

  /** Unset means on in development and test, off in production (see `validateEnv`). */
  SWAGGER_ENABLED: z
    .enum(['true', 'false'])
    .optional()
    .transform((value) => (value === undefined ? undefined : value === 'true')),
  SYNC_CRON: z.string().default('*/15 * * * *'),
  /** Base delay of the exponential retry backoff for failed bank syncs. */
  SYNC_BACKOFF_MS: z.coerce.number().int().min(0).default(2000),
  /** How often due scheduled (recurring) payments are posted. Empty disables the job. */
  RECURRING_CRON: z.string().default('*/15 * * * *'),
});

type ParsedEnv = z.infer<typeof envSchema>;

/** The parsed environment with every default applied. */
export type Env = Omit<ParsedEnv, 'SWAGGER_ENABLED'> & {
  SWAGGER_ENABLED: boolean;
};

/** Words that mark a secret as copied from an example or guessed. */
const PLACEHOLDER_SECRET =
  /change[-_ ]?me|changeit|replace[-_ ]?me|your[-_ ]?secret|example|placeholder|default|password|secret|12345/i;
const MIN_DISTINCT_SECRET_CHARACTERS = 10;

/** True for "abcabcabc…" and "abcabcab": a unit of up to 16 characters that fills the string. */
function repeatsShortUnit(value: string): boolean {
  for (let unit = 1; unit <= 16 && unit * 2 <= value.length; unit += 1) {
    if (value.slice(unit) === value.slice(0, value.length - unit)) return true;
  }
  return false;
}

/** Why a signing secret is unfit for production, or null when it looks random. */
export function weakSecretReason(secret: string): string | null {
  if (PLACEHOLDER_SECRET.test(secret)) {
    return 'it looks like a placeholder';
  }
  if (repeatsShortUnit(secret)) {
    return 'it is a short value repeated';
  }
  if (new Set(secret).size < MIN_DISTINCT_SECRET_CHARACTERS) {
    return 'it uses too few distinct characters';
  }
  return null;
}

export function validateEnv(config: Record<string, unknown>): Env {
  const parsed = envSchema.safeParse(config);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('\n  ');
    throw new Error(`Invalid environment configuration:\n  ${issues}`);
  }

  const production = parsed.data.NODE_ENV === 'production';
  if (production) {
    // The reason is named, the secret never is.
    const weakness = weakSecretReason(parsed.data.JWT_ACCESS_SECRET);
    if (weakness) {
      throw new Error(
        `Invalid environment configuration:\n  JWT_ACCESS_SECRET: ${weakness}. Generate one with: openssl rand -base64 48`,
      );
    }
  }

  return {
    ...parsed.data,
    // API docs describe every route, so they are opt-in in production.
    SWAGGER_ENABLED: parsed.data.SWAGGER_ENABLED ?? !production,
  };
}
