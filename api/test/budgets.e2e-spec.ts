import request from 'supertest';

import {
  createAccount,
  createTestApp,
  registerUser,
  type TestContext,
} from './helpers.js';

describe('budgets (e2e)', () => {
  let ctx: TestContext;
  beforeAll(async () => {
    ctx = await createTestApp();
  });
  afterAll(() => ctx.app.close());

  const server = () => ctx.app.getHttpServer();

  const createBudget = async (
    auth: Record<string, string>,
    category = 'DINING',
    limitMinor = 10_000,
  ) =>
    (
      await request(server())
        .post('/v1/budgets')
        .set(auth)
        .send({ category, limitMinor })
        .expect(201)
    ).body as { id: string; limitMinor: number };

  describe('update and delete', () => {
    it('changes the limit and recomputes progress', async () => {
      const { auth } = await registerUser(ctx);
      const account = await createAccount(ctx, auth);
      const budget = await createBudget(auth);
      await request(server())
        .post('/v1/transactions')
        .set(auth)
        .send({
          accountId: account.id,
          merchant: 'Diner',
          category: 'DINING',
          amountMinor: -8_500,
        })
        .expect(201);

      const { body } = await request(server())
        .patch(`/v1/budgets/${budget.id}`)
        .set(auth)
        .send({ limitMinor: 20_000 })
        .expect(200);

      expect(body).toMatchObject({
        id: budget.id,
        category: 'DINING',
        limitMinor: 20_000,
        spentMinor: 8_500,
        remainingMinor: 11_500,
        percentUsed: 42,
        status: 'ok',
      });
    });

    it('deletes a budget, and frees its category for a new one', async () => {
      const { auth } = await registerUser(ctx);
      const budget = await createBudget(auth);

      await request(server())
        .delete(`/v1/budgets/${budget.id}`)
        .set(auth)
        .expect(204);

      const list = await request(server()).get('/v1/budgets').set(auth).expect(200);
      expect(list.body.data).toEqual([]);
      await createBudget(auth, 'DINING', 5_000);
    });

    it('answers 404 when the budget no longer exists', async () => {
      const { auth } = await registerUser(ctx);
      const budget = await createBudget(auth);
      await request(server()).delete(`/v1/budgets/${budget.id}`).set(auth).expect(204);

      await request(server()).delete(`/v1/budgets/${budget.id}`).set(auth).expect(404);
      await request(server())
        .patch(`/v1/budgets/${budget.id}`)
        .set(auth)
        .send({ limitMinor: 1_000 })
        .expect(404);
    });
  });

  describe('month', () => {
    it('reports spending for the requested month only', async () => {
      const { auth } = await registerUser(ctx);
      const account = await createAccount(ctx, auth);
      await createBudget(auth);
      await request(server())
        .post('/v1/transactions')
        .set(auth)
        .send({
          accountId: account.id,
          merchant: 'Old diner',
          category: 'DINING',
          amountMinor: -4_000,
          occurredAt: '2025-01-15T12:00:00.000Z',
        })
        .expect(201);

      const january = await request(server())
        .get('/v1/budgets')
        .query({ month: '2025-01' })
        .set(auth)
        .expect(200);
      expect(january.body.month).toBe('2025-01');
      expect(january.body.data[0]).toMatchObject({ limitMinor: 10_000, spentMinor: 4_000 });

      const now = await request(server()).get('/v1/budgets').set(auth).expect(200);
      expect(now.body.data[0]).toMatchObject({ limitMinor: 10_000, spentMinor: 0 });
    });
  });

  describe('validation and access', () => {
    it('refuses a budget for income, or with a limit that is not positive', async () => {
      const { auth } = await registerUser(ctx);
      const post = (body: object) =>
        request(server()).post('/v1/budgets').set(auth).send(body);

      await post({ category: 'INCOME', limitMinor: 1_000 }).expect(400);
      await post({ category: 'DINING', limitMinor: 0 }).expect(400);
      await post({ category: 'DINING', limitMinor: -5 }).expect(400);
      await post({ category: 'DINING', limitMinor: 10.5 }).expect(400);
      await post({ category: 'NOPE', limitMinor: 1_000 }).expect(400);
    });

    it('refuses an update that changes anything but the limit', async () => {
      const { auth } = await registerUser(ctx);
      const budget = await createBudget(auth);
      const patch = (body: object) =>
        request(server()).patch(`/v1/budgets/${budget.id}`).set(auth).send(body);

      await patch({}).expect(400);
      await patch({ limitMinor: 0 }).expect(400);
      await patch({ category: 'GROCERIES' }).expect(400);
    });

    it('refuses a malformed id or month', async () => {
      const { auth } = await registerUser(ctx);

      await request(server()).patch('/v1/budgets/not-a-uuid').set(auth).send({ limitMinor: 1_000 }).expect(400);
      await request(server()).delete('/v1/budgets/not-a-uuid').set(auth).expect(400);
      await request(server()).get('/v1/budgets').query({ month: '2025-13' }).set(auth).expect(400);
      await request(server()).get('/v1/budgets').query({ month: 'January' }).set(auth).expect(400);
    });

    it('requires a signed-in user', async () => {
      await request(server()).get('/v1/budgets').expect(401);
      await request(server()).post('/v1/budgets').send({ category: 'DINING', limitMinor: 1_000 }).expect(401);
      await request(server())
        .patch('/v1/budgets/0190c2f0-0000-7000-8000-000000000000')
        .send({ limitMinor: 1_000 })
        .expect(401);
      await request(server()).delete('/v1/budgets/0190c2f0-0000-7000-8000-000000000000').expect(401);
    });

    it("never lets one user see or change another user's budget", async () => {
      const owner = await registerUser(ctx);
      const intruder = await registerUser(ctx);
      const budget = await createBudget(owner.auth);

      await request(server())
        .patch(`/v1/budgets/${budget.id}`)
        .set(intruder.auth)
        .send({ limitMinor: 1 })
        .expect(404);
      await request(server()).delete(`/v1/budgets/${budget.id}`).set(intruder.auth).expect(404);

      const theirs = await request(server()).get('/v1/budgets').set(intruder.auth).expect(200);
      expect(theirs.body.data).toEqual([]);
      const mine = await request(server()).get('/v1/budgets').set(owner.auth).expect(200);
      expect(mine.body.data[0]).toMatchObject({ id: budget.id, limitMinor: 10_000 });
    });
  });
});
