import type { INestApplication } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import request from 'supertest';
import type { App } from 'supertest/types.js';

import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';

describe('AuthController rate limits', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }])],
      controllers: [AuthController],
      providers: [
        {
          provide: AuthService,
          useValue: { login: () => ({}), refresh: () => ({}) },
        },
        { provide: APP_GUARD, useClass: ThrottlerGuard },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterEach(() => app.close());

  const body = { refreshToken: 'token' };

  const statuses = async (path: string, count: number) => {
    const results: number[] = [];
    for (let i = 0; i < count; i += 1) {
      results.push(
        (await request(app.getHttpServer()).post(path).send(body)).status,
      );
    }
    return results;
  };

  it('allows 60 refreshes a minute, then answers 429 with Retry-After', async () => {
    expect(new Set(await statuses('/auth/refresh', 60))).toEqual(
      new Set([200]),
    );
    const blocked = await request(app.getHttpServer())
      .post('/auth/refresh')
      .send(body);
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0);
  });

  it('keeps the stricter limit of 10 on login', async () => {
    const results = await statuses('/auth/login', 11);
    expect(results.filter((status) => status === 200)).toHaveLength(10);
    expect(results.at(-1)).toBe(429);
  });
});
