import { ConsoleLogger, type LogLevel } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';

import { AppModule } from './app.module.js';
import { envSchema } from './config/env.js';
import { setupApp } from './setup-app.js';

const LEVELS: LogLevel[] = [
  'fatal',
  'error',
  'warn',
  'log',
  'debug',
  'verbose',
];

// Local development convenience; containers inject real environment variables.
try {
  process.loadEnvFile();
} catch {
  // no .env file
}

async function bootstrap() {
  const { NODE_ENV, LOG_LEVEL, PORT } = envSchema
    .pick({ NODE_ENV: true, LOG_LEVEL: true, PORT: true })
    .parse(process.env);
  const production = NODE_ENV === 'production';

  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bufferLogs: true,
    logger: new ConsoleLogger({
      json: production,
      colors: !production,
      logLevels: LEVELS.slice(0, LEVELS.indexOf(LOG_LEVEL) + 1),
      redact: [
        'authorization',
        'password',
        'refreshToken',
        'idToken',
        'accessToken',
      ],
    }),
  });

  setupApp(app);
  await app.listen(PORT, '0.0.0.0');
}

await bootstrap();
