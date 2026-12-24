import { defineConfig } from 'vitest/config';

const databaseUrl =
  process.env.TEST_DATABASE_URL ??
  'postgresql://pocketcfo:pocketcfo@localhost:5433/pocketcfo_test?schema=public';
// DB 15 keeps queue state away from anything a dev server keeps in DB 0.
const redisUrl = process.env.TEST_REDIS_URL ?? 'redis://localhost:6380/15';

const testEnv = {
  NODE_ENV: 'test',
  DATABASE_URL: databaseUrl,
  REDIS_URL: redisUrl,
  JWT_ACCESS_SECRET: 'e2e-secret-e2e-secret-e2e-secret-e2e-secret',
  GOOGLE_CLIENT_IDS: 'test-client-id',
  SYNC_CRON: '',
  RECURRING_CRON: '',
  SYNC_BACKOFF_MS: '50',
  SWAGGER_ENABLED: 'false',
  THROTTLE_ENABLED: 'false',
  LOG_LEVEL: 'fatal',
};
// globalSetup runs in this process, so it needs the variables too.
Object.assign(process.env, testEnv);

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['test/**/*.e2e-spec.ts'],
    globalSetup: ['./test/global-setup.ts'],
    // Specs share one database, so run them one after another.
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 60_000,
    env: testEnv,
  },
});
