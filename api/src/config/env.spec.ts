import { randomBytes } from 'node:crypto';

import { validateEnv, weakSecretReason } from './env.js';

const strongSecret = () => randomBytes(48).toString('base64');

const base = {
  DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
  REDIS_URL: 'redis://localhost:6379',
};

const production = (overrides: Record<string, unknown> = {}) => ({
  ...base,
  NODE_ENV: 'production',
  JWT_ACCESS_SECRET: strongSecret(),
  ...overrides,
});

describe('weakSecretReason', () => {
  it.each([
    // The value shipped in .env.example.
    ['change-me-change-me-change-me-change-me', 'placeholder'],
    ['please-REPLACE-me-with-something-long-enough', 'placeholder'],
    ['my-super-secret-signing-key-for-the-api', 'placeholder'],
    ['a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4', 'repeated'],
    ['abcdefghabcdefghabcdefghabcdefghabcdefgh', 'repeated'],
    ['aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', 'repeated'],
    ['abababcbcbcabcabcbabcabcbcbabcabcbcbabcbcba', 'distinct'],
  ])('rejects %s', (secret, kind) => {
    const reason = weakSecretReason(secret);
    expect(reason).not.toBeNull();
    if (kind === 'placeholder') expect(reason).toMatch(/placeholder/);
    if (kind === 'repeated') expect(reason).toMatch(/repeated/);
    if (kind === 'distinct') expect(reason).toMatch(/distinct/);
  });

  it('accepts what the documented commands generate', () => {
    for (let i = 0; i < 200; i += 1) {
      expect(weakSecretReason(strongSecret())).toBeNull();
      expect(weakSecretReason(randomBytes(32).toString('hex'))).toBeNull();
    }
  });
});

describe('validateEnv', () => {
  describe('JWT_ACCESS_SECRET in production', () => {
    it('refuses the example secret without printing it', () => {
      const secret = 'change-me-change-me-change-me-change-me';
      expect(() => validateEnv(production({ JWT_ACCESS_SECRET: secret }))).toThrow(
        /JWT_ACCESS_SECRET: it looks like a placeholder/,
      );
      try {
        validateEnv(production({ JWT_ACCESS_SECRET: secret }));
      } catch (error) {
        expect((error as Error).message).not.toContain(secret);
      }
    });

    it('accepts a random secret', () => {
      expect(() => validateEnv(production())).not.toThrow();
    });
  });

  it('still accepts the example secret outside production', () => {
    const secret = 'change-me-change-me-change-me-change-me';
    for (const NODE_ENV of ['development', 'test']) {
      expect(() =>
        validateEnv({ ...base, NODE_ENV, JWT_ACCESS_SECRET: secret }),
      ).not.toThrow();
    }
  });

  it('keeps the minimum length everywhere', () => {
    expect(() =>
      validateEnv({ ...base, NODE_ENV: 'development', JWT_ACCESS_SECRET: 'short' }),
    ).toThrow(/at least 32 characters/);
  });

  describe('SWAGGER_ENABLED', () => {
    const swagger = (env: Record<string, unknown>) =>
      validateEnv({ ...production(), ...env }).SWAGGER_ENABLED;

    it('is off by default in production', () => {
      expect(swagger({})).toBe(false);
    });

    it('is on by default in development and test', () => {
      const secret = strongSecret();
      for (const NODE_ENV of ['development', 'test']) {
        expect(swagger({ NODE_ENV, JWT_ACCESS_SECRET: secret })).toBe(true);
      }
    });

    it('can be turned on in production, and off elsewhere, on purpose', () => {
      expect(swagger({ SWAGGER_ENABLED: 'true' })).toBe(true);
      expect(swagger({ NODE_ENV: 'development', SWAGGER_ENABLED: 'false' })).toBe(
        false,
      );
    });
  });
});
