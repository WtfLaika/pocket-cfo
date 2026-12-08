import request from 'supertest';

import {
  createAccount,
  createTestApp,
  registerUser,
  type TestContext,
} from './helpers.js';

describe('profile currency (e2e)', () => {
  let ctx: TestContext;
  beforeAll(async () => {
    ctx = await createTestApp();
  });
  afterAll(() => ctx.app.close());

  const server = () => ctx.app.getHttpServer();

  const changeTo = (auth: Record<string, string>, currency: string) =>
    request(server()).patch('/v1/me').set(auth).send({ currency });

  it('moves empty accounts to the new currency', async () => {
    const { auth } = await registerUser(ctx);
    const account = await createAccount(ctx, auth, { balanceMinor: 0 });

    await changeTo(auth, 'JPY').expect(200);

    const response = await request(server())
      .get(`/v1/accounts/${account.id}`)
      .set(auth)
      .expect(200);
    expect(response.body.currency).toBe('JPY');
  });

  it('refuses a change once an account holds money, and changes nothing', async () => {
    const { auth } = await registerUser(ctx);
    const account = await createAccount(ctx, auth, { balanceMinor: 100 });

    await changeTo(auth, 'JPY').expect(409);

    const [me, stored] = await Promise.all([
      request(server()).get('/v1/me').set(auth),
      request(server()).get(`/v1/accounts/${account.id}`).set(auth),
    ]);
    expect(me.body.currency).toBe('USD');
    expect(stored.body).toMatchObject({ currency: 'USD', balanceMinor: 100 });
  });

  it('refuses a change once a transaction exists, even at a zero balance', async () => {
    const { auth } = await registerUser(ctx);
    const account = await createAccount(ctx, auth, { balanceMinor: 500 });
    await request(server())
      .post('/v1/transactions')
      .set(auth)
      .send({
        accountId: account.id,
        merchant: 'Cafe',
        category: 'DINING',
        amountMinor: -500,
      })
      .expect(201);

    await changeTo(auth, 'EUR').expect(409);
  });

  it('refuses a change once a budget exists', async () => {
    const { auth } = await registerUser(ctx);
    await request(server())
      .post('/v1/budgets')
      .set(auth)
      .send({ category: 'DINING', limitMinor: 10_000 })
      .expect(201);

    await changeTo(auth, 'EUR').expect(409);
  });

  it('accepts the current currency when data exists', async () => {
    const { auth } = await registerUser(ctx);
    await createAccount(ctx, auth, { balanceMinor: 100 });

    await changeTo(auth, 'USD').expect(200);
  });

  it('is not blocked by another user’s data', async () => {
    const other = await registerUser(ctx);
    await createAccount(ctx, other.auth, { balanceMinor: 100 });
    const { auth } = await registerUser(ctx);

    await changeTo(auth, 'GBP').expect(200);
  });
});
