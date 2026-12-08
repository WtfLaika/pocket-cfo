import { randomUUID } from 'node:crypto';

import request from 'supertest';

import { createTestApp, registerUser, type TestContext } from './helpers.js';

describe('auth (e2e)', () => {
  let ctx: TestContext;
  beforeAll(async () => {
    ctx = await createTestApp();
  });
  afterAll(() => ctx.app.close());

  it('registers, rejects duplicates and weak passwords', async () => {
    const user = await registerUser(ctx);
    expect(user.accessToken).toBeTruthy();

    await request(ctx.app.getHttpServer())
      .post('/v1/auth/register')
      .send({
        email: user.email,
        password: 'correct-horse-battery',
        displayName: 'Dup',
      })
      .expect(409);

    await request(ctx.app.getHttpServer())
      .post('/v1/auth/register')
      .send({
        email: 'weak@example.com',
        password: 'short',
        displayName: 'Weak',
      })
      .expect(400);
  });

  it('logs in with valid credentials only', async () => {
    const { email } = await registerUser(ctx);
    await request(ctx.app.getHttpServer())
      .post('/v1/auth/login')
      .send({ email, password: 'wrong-password-123' })
      .expect(401);
    const ok = await request(ctx.app.getHttpServer())
      .post('/v1/auth/login')
      .send({ email, password: 'correct-horse-battery' })
      .expect(200);
    expect(ok.body.tokens.expiresIn).toBeGreaterThan(0);
  });

  it('protects routes and serves the profile', async () => {
    const { auth, email } = await registerUser(ctx);
    await request(ctx.app.getHttpServer()).get('/v1/me').expect(401);
    await request(ctx.app.getHttpServer())
      .get('/v1/me')
      .set('Authorization', 'Bearer garbage')
      .expect(401);
    const me = await request(ctx.app.getHttpServer())
      .get('/v1/me')
      .set(auth)
      .expect(200);
    expect(me.body.email).toBe(email);
  });

  it('fills a new user with starter data once, in their currency', async () => {
    const { auth } = await registerUser(ctx);
    const server = ctx.app.getHttpServer();
    const completeOnboarding = () =>
      request(server)
        .patch('/v1/me')
        .set(auth)
        .send({ currency: 'EUR', onboardingCompleted: true })
        .expect(200);

    await completeOnboarding();
    await completeOnboarding();

    const accounts = await request(server)
      .get('/v1/accounts')
      .set(auth)
      .expect(200);
    expect(accounts.body.data).toHaveLength(1);
    expect(accounts.body.data[0]).toMatchObject({
      balanceMinor: 300_000,
      currency: 'EUR',
    });
    const transactions = await request(server)
      .get('/v1/transactions')
      .set(auth)
      .expect(200);
    expect(transactions.body.data).toHaveLength(8);
  });

  it('updates the profile (currency, locale, onboarding)', async () => {
    const { auth } = await registerUser(ctx);
    const response = await request(ctx.app.getHttpServer())
      .patch('/v1/me')
      .set(auth)
      .send({ currency: 'EUR', locale: 'es', onboardingCompleted: true })
      .expect(200);
    expect(response.body).toMatchObject({
      currency: 'EUR',
      locale: 'es',
      onboardingCompleted: true,
    });
    await request(ctx.app.getHttpServer())
      .patch('/v1/me')
      .set(auth)
      .send({ role: 'admin' })
      .expect(400);
  });

  it('rotates refresh tokens and revokes the family when one is reused', async () => {
    const { refreshToken: first } = await registerUser(ctx);
    const rotated = await request(ctx.app.getHttpServer())
      .post('/v1/auth/refresh')
      .send({ refreshToken: first })
      .expect(200);
    const second = rotated.body.tokens.refreshToken as string;
    expect(second).not.toBe(first);

    // Replaying the already-spent token is treated as theft...
    await request(ctx.app.getHttpServer())
      .post('/v1/auth/refresh')
      .send({ refreshToken: first })
      .expect(401);
    // ...and takes the legitimate descendant down with it.
    await request(ctx.app.getHttpServer())
      .post('/v1/auth/refresh')
      .send({ refreshToken: second })
      .expect(401);
  });

  it('logout revokes the session', async () => {
    const { refreshToken } = await registerUser(ctx);
    await request(ctx.app.getHttpServer())
      .post('/v1/auth/logout')
      .send({ refreshToken })
      .expect(204);
    await request(ctx.app.getHttpServer())
      .post('/v1/auth/refresh')
      .send({ refreshToken })
      .expect(401);
  });

  describe('google', () => {
    it('creates a user on first sign-in and reuses it afterwards', async () => {
      ctx.google.identities.set('token-a-0000000000000000', {
        subject: `google-sub-${randomUUID()}`,
        email: `google.${randomUUID()}@example.com`,
        emailVerified: true,
        name: 'Google User',
      });
      const first = await request(ctx.app.getHttpServer())
        .post('/v1/auth/google')
        .send({ idToken: 'token-a-0000000000000000' })
        .expect(200);
      const second = await request(ctx.app.getHttpServer())
        .post('/v1/auth/google')
        .send({ idToken: 'token-a-0000000000000000' })
        .expect(200);
      expect(second.body.user.id).toBe(first.body.user.id);
      expect(first.body.user.displayName).toBe('Google User');
    });

    it('links to an existing account only when the email is verified', async () => {
      const { email, userId } = await registerUser(ctx);
      ctx.google.identities.set('token-unverified-00000000', {
        subject: `google-sub-${randomUUID()}`,
        email,
        emailVerified: false,
        name: null,
      });
      await request(ctx.app.getHttpServer())
        .post('/v1/auth/google')
        .send({ idToken: 'token-unverified-00000000' })
        .expect(401);

      ctx.google.identities.set('token-verified-000000000', {
        subject: `google-sub-${randomUUID()}`,
        email,
        emailVerified: true,
        name: null,
      });
      const linked = await request(ctx.app.getHttpServer())
        .post('/v1/auth/google')
        .send({ idToken: 'token-verified-000000000' })
        .expect(200);
      expect(linked.body.user.id).toBe(userId);
    });

    it('rejects tokens the provider does not recognise', async () => {
      await request(ctx.app.getHttpServer())
        .post('/v1/auth/google')
        .send({ idToken: 'unknown-token-00000000000' })
        .expect(401);
    });
  });
});
