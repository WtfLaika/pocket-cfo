import { UnauthorizedException, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';

import { AppModule } from '../src/app.module.js';
import {
  GoogleIdTokenVerifier,
  type GoogleIdentity,
} from '../src/auth/google-id-token.verifier.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { setupApp } from '../src/setup-app.js';
import {
  BankConnectionError,
  SimulatedBank,
  type BankTransaction,
} from '../src/sync/simulated-bank.js';

/** Deterministic stand-ins for the two external dependencies. */
export class FakeGoogleVerifier extends GoogleIdTokenVerifier {
  identities = new Map<string, GoogleIdentity>();

  async verify(idToken: string): Promise<GoogleIdentity> {
    const identity = this.identities.get(idToken);
    if (!identity) throw new UnauthorizedException('Invalid Google token');
    return identity;
  }
}

export class FakeBank extends SimulatedBank {
  mode: 'ok' | 'fail' = 'ok';
  activity: BankTransaction[] = [
    {
      merchant: 'Test Cafe',
      category: 'DINING',
      amountMinor: -450,
      occurredAt: new Date(),
    },
    {
      merchant: 'Test Market',
      category: 'GROCERIES',
      amountMinor: -1250,
      occurredAt: new Date(),
    },
  ];

  override fetchActivity(bank: string): BankTransaction[] {
    if (this.mode === 'fail') throw new BankConnectionError(bank);
    return this.activity;
  }
}

export interface TestContext {
  app: INestApplication;
  prisma: PrismaService;
  google: FakeGoogleVerifier;
  bank: FakeBank;
  http: ReturnType<typeof request>;
}

export async function createTestApp(): Promise<TestContext> {
  const google = new FakeGoogleVerifier();
  const bank = new FakeBank();
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(GoogleIdTokenVerifier)
    .useValue(google)
    .overrideProvider(SimulatedBank)
    .useValue(bank)
    .compile();

  const app = moduleRef.createNestApplication();
  setupApp(app);
  await app.init();
  return {
    app,
    prisma: app.get(PrismaService),
    google,
    bank,
    http: request(app.getHttpServer()) as never,
  };
}

let counter = 0;

export async function registerUser(
  ctx: TestContext,
  overrides: Record<string, unknown> = {},
) {
  counter += 1;
  const email = `user${Date.now()}${counter}@example.com`;
  const response = await request(ctx.app.getHttpServer())
    .post('/v1/auth/register')
    .send({
      email,
      password: 'correct-horse-battery',
      displayName: 'Test User',
      ...overrides,
    })
    .expect(201);
  const tokens = response.body.tokens as {
    accessToken: string;
    refreshToken: string;
  };
  return {
    email,
    userId: response.body.user.id as string,
    ...tokens,
    auth: { Authorization: `Bearer ${tokens.accessToken}` },
  };
}

export async function createAccount(
  ctx: TestContext,
  auth: Record<string, string>,
  body: Record<string, unknown> = {},
) {
  const response = await request(ctx.app.getHttpServer())
    .post('/v1/accounts')
    .set(auth)
    .send({
      name: 'Checking',
      bank: 'Chase',
      type: 'CHECKING',
      balanceMinor: 100_000,
      ...body,
    })
    .expect(201);
  return response.body as { id: string; balanceMinor: number };
}

export async function waitFor<T>(
  fn: () => Promise<T | undefined | false>,
  timeoutMs = 10_000,
): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = await fn();
    if (value) return value;
    if (Date.now() > deadline) throw new Error('waitFor timed out');
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}
