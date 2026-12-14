import { randomUUID } from 'node:crypto';

import request from 'supertest';

import {
  createAccount,
  createTestApp,
  registerUser,
  type TestContext,
} from './helpers.js';

const PASSWORD = 'correct-horse-battery';

describe('account deletion (e2e)', () => {
  let ctx: TestContext;
  beforeAll(async () => {
    ctx = await createTestApp();
  });
  afterAll(() => ctx.app.close());

  const server = () => ctx.app.getHttpServer();

  const del = (auth: Record<string, string>, body: object = {}) =>
    request(server()).delete('/v1/me').set(auth).send(body);

  /** An account with data in every table the deletion has to reach. */
  async function userWithData() {
    const user = await registerUser(ctx);
    const account = await createAccount(ctx, user.auth, {
      balanceMinor: 5_000,
    });
    await request(server())
      .post('/v1/transactions')
      .set(user.auth)
      .send({
        accountId: account.id,
        merchant: 'Cafe',
        category: 'DINING',
        amountMinor: -450,
      })
      .expect(201);
    await request(server())
      .post('/v1/budgets')
      .set(user.auth)
      .send({ category: 'DINING', limitMinor: 10_000 })
      .expect(201);
    await ctx.prisma.syncEvent.create({
      data: {
        userId: user.userId,
        accountId: account.id,
        state: 'SYNCED',
        detail: 'BALANCE_UPDATED',
      },
    });
    return { ...user, account };
  }

  const rowCount = async (userId: string) => ({
    users: await ctx.prisma.user.count({ where: { id: userId } }),
    accounts: await ctx.prisma.account.count({ where: { userId } }),
    transactions: await ctx.prisma.transaction.count({ where: { userId } }),
    budgets: await ctx.prisma.budget.count({ where: { userId } }),
    syncEvents: await ctx.prisma.syncEvent.count({ where: { userId } }),
    refreshTokens: await ctx.prisma.refreshToken.count({ where: { userId } }),
    identities: await ctx.prisma.authIdentity.count({ where: { userId } }),
  });

  it('deletes the account and everything in it after the password is confirmed', async () => {
    const user = await userWithData();
    expect((await rowCount(user.userId)).transactions).toBe(1);

    await del(user.auth, { password: PASSWORD }).expect(204);

    expect(await rowCount(user.userId)).toEqual({
      users: 0,
      accounts: 0,
      transactions: 0,
      budgets: 0,
      syncEvents: 0,
      refreshTokens: 0,
      identities: 0,
    });
    // The session cannot be revived, and the credentials are gone.
    await request(server())
      .post('/v1/auth/refresh')
      .send({ refreshToken: user.refreshToken })
      .expect(401);
    await request(server())
      .post('/v1/auth/login')
      .send({ email: user.email, password: PASSWORD })
      .expect(401);
    // The access token has not expired, but the account behind it is gone.
    await request(server()).get('/v1/me').set(user.auth).expect(401);
    await request(server())
      .post('/v1/accounts')
      .set(user.auth)
      .send({ name: 'Again', bank: 'Bank', type: 'CHECKING' })
      .expect(401);
  });

  it('keeps the account when the password is wrong, or nothing is sent', async () => {
    const user = await userWithData();

    await del(user.auth, { password: 'not-the-password-0' }).expect(403);
    await del(user.auth).expect(400);
    await del(user.auth, { password: '' }).expect(400);
    await del(user.auth, { password: PASSWORD, extra: true }).expect(400);

    expect((await rowCount(user.userId)).users).toBe(1);
    // A wrong password is not an expired session: the same token still works.
    await request(server()).get('/v1/me').set(user.auth).expect(200);
  });

  it('requires a signed-in caller', async () => {
    await request(server())
      .delete('/v1/me')
      .send({ password: PASSWORD })
      .expect(401);
  });

  it("never touches another user's data", async () => {
    const victim = await userWithData();
    const attacker = await userWithData();

    await del(attacker.auth, { password: PASSWORD }).expect(204);

    expect(await rowCount(victim.userId)).toMatchObject({
      users: 1,
      accounts: 1,
      transactions: 1,
      budgets: 1,
    });
    // Their own password does not confirm someone else's account.
    await del(victim.auth, { password: 'attacker-guess-0000' }).expect(403);
  });

  describe('with Google', () => {
    const googleUser = async (subject = `google-sub-${randomUUID()}`) => {
      const idToken = `token-${randomUUID()}`;
      ctx.google.identities.set(idToken, {
        subject,
        email: `google.${randomUUID()}@example.com`,
        emailVerified: true,
        name: 'Google User',
      });
      const response = await request(server())
        .post('/v1/auth/google')
        .send({ idToken, createAccount: true })
        .expect(200);
      return {
        userId: response.body.user.id as string,
        idToken,
        auth: { Authorization: `Bearer ${response.body.tokens.accessToken}` },
      };
    };

    it('confirms an account that has no password with its own Google identity', async () => {
      const user = await googleUser();
      // A password cannot confirm an account that has none.
      await del(user.auth, { password: PASSWORD }).expect(403);
      expect((await rowCount(user.userId)).users).toBe(1);

      await del(user.auth, { idToken: user.idToken }).expect(204);

      expect(await rowCount(user.userId)).toMatchObject({
        users: 0,
        refreshTokens: 0,
        identities: 0,
      });
    });

    it("refuses another person's Google identity, or a token Google rejects", async () => {
      const owner = await googleUser();
      const other = await googleUser();

      await del(owner.auth, { idToken: other.idToken }).expect(403);
      await del(owner.auth, { idToken: 'unknown-token-0000000000000' }).expect(
        403,
      );

      expect((await rowCount(owner.userId)).users).toBe(1);
      expect((await rowCount(other.userId)).users).toBe(1);
    });

    it('also works for a password account that linked Google', async () => {
      const user = await registerUser(ctx);
      const idToken = `token-${randomUUID()}`;
      ctx.google.identities.set(idToken, {
        subject: `google-sub-${randomUUID()}`,
        email: `unrelated.${randomUUID()}@example.com`,
        emailVerified: true,
        name: null,
      });
      // This Google identity belongs to nobody linked to the password account.
      await del(user.auth, { idToken }).expect(403);

      await ctx.prisma.authIdentity.create({
        data: {
          userId: user.userId,
          provider: 'GOOGLE',
          subject: ctx.google.identities.get(idToken)!.subject,
          email: null,
        },
      });
      await del(user.auth, { idToken }).expect(204);
    });
  });
});
