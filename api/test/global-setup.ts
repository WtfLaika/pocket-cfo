import { execFileSync } from 'node:child_process';

import { Redis } from 'ioredis';
import pg from 'pg';

/** Creates the test database if needed, applies migrations and clears the test Redis DB. */
export default async function globalSetup() {
  const databaseUrl = process.env.DATABASE_URL!;
  const url = new URL(databaseUrl);
  const databaseName = url.pathname.slice(1);

  const admin = new pg.Client({
    connectionString: databaseUrl.replace(`/${databaseName}`, '/postgres'),
  });
  await admin.connect();
  try {
    const { rowCount } = await admin.query(
      'SELECT 1 FROM pg_database WHERE datname = $1',
      [databaseName],
    );
    if (!rowCount)
      await admin.query(`CREATE DATABASE "${databaseName.replace(/"/g, '')}"`);
  } finally {
    await admin.end();
  }

  execFileSync('node_modules/.bin/prisma', ['migrate', 'deploy'], {
    env: process.env,
    stdio: 'pipe',
  });

  const redis = new Redis(process.env.REDIS_URL!);
  await redis.flushdb();
  await redis.quit();
}
