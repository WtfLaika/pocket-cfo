import request from 'supertest';

import {
  createAccount,
  createTestApp,
  registerUser,
  type TestContext,
} from './helpers.js';

describe('finance (e2e)', () => {
  let ctx: TestContext;
  beforeAll(async () => {
    ctx = await createTestApp();
  });
  afterAll(() => ctx.app.close());

  const server = () => ctx.app.getHttpServer();

  describe('transactions and balances', () => {
    it('answers 400 to a cursor whose id is not a UUID', async () => {
      const { auth } = await registerUser(ctx);
      const cursor = Buffer.from(
        JSON.stringify({ t: new Date().toISOString(), id: 'not-a-uuid' }),
      ).toString('base64url');

      await request(server())
        .get('/v1/transactions')
        .query({ cursor })
        .set(auth)
        .expect(400);
    });

    it('keeps the account balance in step with create, update and delete', async () => {
      const { auth } = await registerUser(ctx);
      const account = await createAccount(ctx, auth, { balanceMinor: 100_000 });
      const balance = async () =>
        (
          await request(server())
            .get(`/v1/accounts/${account.id}`)
            .set(auth)
            .expect(200)
        ).body.balanceMinor;

      const created = await request(server())
        .post('/v1/transactions')
        .set(auth)
        .send({
          accountId: account.id,
          merchant: 'Whole Foods',
          category: 'GROCERIES',
          amountMinor: -12_743,
        })
        .expect(201);
      expect(await balance()).toBe(87_257);

      await request(server())
        .patch(`/v1/transactions/${created.body.id}`)
        .set(auth)
        .send({ amountMinor: -10_000 })
        .expect(200);
      expect(await balance()).toBe(90_000);

      await request(server())
        .delete(`/v1/transactions/${created.body.id}`)
        .set(auth)
        .expect(204);
      expect(await balance()).toBe(100_000);
      await request(server())
        .get(`/v1/transactions/${created.body.id}`)
        .set(auth)
        .expect(404);
    });

    it('moves the balance between accounts when a transaction is reassigned', async () => {
      const { auth } = await registerUser(ctx);
      const from = await createAccount(ctx, auth, { balanceMinor: 50_000 });
      const to = await createAccount(ctx, auth, {
        name: 'Card',
        balanceMinor: 0,
        type: 'CREDIT',
      });
      const tx = await request(server())
        .post('/v1/transactions')
        .set(auth)
        .send({
          accountId: from.id,
          merchant: 'Uber',
          category: 'TRANSPORT',
          amountMinor: -2_000,
        })
        .expect(201);
      await request(server())
        .patch(`/v1/transactions/${tx.body.id}`)
        .set(auth)
        .send({ accountId: to.id })
        .expect(200);

      const accounts = (
        await request(server()).get('/v1/accounts').set(auth).expect(200)
      ).body.data as {
        id: string;
        balanceMinor: number;
      }[];
      expect(accounts.find((a) => a.id === from.id)?.balanceMinor).toBe(50_000);
      expect(accounts.find((a) => a.id === to.id)?.balanceMinor).toBe(-2_000);
    });

    it('keeps the balance exact when the same transaction is edited at once', async () => {
      const { auth } = await registerUser(ctx);
      const account = await createAccount(ctx, auth, { balanceMinor: 100_000 });
      const created = await request(server())
        .post('/v1/transactions')
        .set(auth)
        .send({
          accountId: account.id,
          merchant: 'Rent',
          category: 'UTILITIES',
          amountMinor: -1_000,
        })
        .expect(201);

      // Each edit sets a different amount; whichever is stored last must be the
      // one the balance reflects.
      const edits = Array.from({ length: 12 }, (_, index) => -2_000 - index * 100);
      await Promise.all(
        edits.map((amountMinor) =>
          request(server())
            .patch(`/v1/transactions/${created.body.id}`)
            .set(auth)
            .send({ amountMinor })
            .expect(200),
        ),
      );

      const stored = await request(server())
        .get(`/v1/transactions/${created.body.id}`)
        .set(auth)
        .expect(200);
      const balance = await request(server())
        .get(`/v1/accounts/${account.id}`)
        .set(auth)
        .expect(200);
      expect(balance.body.balanceMinor).toBe(100_000 + stored.body.amountMinor);
    });

    it('stays consistent when edits and a delete of one transaction race', async () => {
      const { auth } = await registerUser(ctx);
      const account = await createAccount(ctx, auth, { balanceMinor: 100_000 });
      const created = await request(server())
        .post('/v1/transactions')
        .set(auth)
        .send({
          accountId: account.id,
          merchant: 'Gym',
          category: 'HEALTH',
          amountMinor: -1_000,
        })
        .expect(201);

      const path = `/v1/transactions/${created.body.id}`;
      const results = await Promise.all([
        request(server()).patch(path).set(auth).send({ amountMinor: -5_000 }),
        request(server()).patch(path).set(auth).send({ amountMinor: -7_000 }),
        request(server()).delete(path).set(auth),
        request(server()).patch(path).set(auth).send({ amountMinor: -9_000 }),
      ]);
      // A request that lost to the delete sees a missing transaction, nothing else.
      for (const { status } of results) expect([200, 204, 404]).toContain(status);

      const stillThere = await request(server()).get(path).set(auth);
      const balance = await request(server())
        .get(`/v1/accounts/${account.id}`)
        .set(auth)
        .expect(200);
      expect(balance.body.balanceMinor).toBe(
        100_000 + (stillThere.status === 200 ? stillThere.body.amountMinor : 0),
      );
    });

    it('validates input', async () => {
      const { auth } = await registerUser(ctx);
      const account = await createAccount(ctx, auth);
      const post = (body: object) =>
        request(server())
          .post('/v1/transactions')
          .set(auth)
          .send({
            accountId: account.id,
            merchant: 'X',
            category: 'DINING',
            amountMinor: -100,
            ...body,
          });
      await post({ amountMinor: 0 }).expect(400);
      await post({ amountMinor: 10.5 }).expect(400);
      await post({ category: 'NOPE' }).expect(400);
      await post({ category: 'INCOME', amountMinor: -100 }).expect(400);
      await post({ accountId: '00000000-0000-4000-8000-000000000000' }).expect(
        404,
      );
    });

    it('paginates with a stable cursor and filters', async () => {
      const { auth } = await registerUser(ctx);
      const account = await createAccount(ctx, auth);
      for (let i = 0; i < 5; i += 1) {
        await request(server())
          .post('/v1/transactions')
          .set(auth)
          .send({
            accountId: account.id,
            merchant: i % 2 ? 'Cafe Nero' : 'Market',
            category: i % 2 ? 'DINING' : 'GROCERIES',
            amountMinor: -(100 + i),
            occurredAt: `2026-09-0${i + 1}T10:00:00Z`,
          })
          .expect(201);
      }

      const seen: string[] = [];
      let cursor: string | null = null;
      do {
        const page: {
          body: {
            data: { merchant: string; occurredAt: string }[];
            nextCursor: string | null;
          };
        } = await request(server())
          .get('/v1/transactions')
          .query({ limit: 2, ...(cursor && { cursor }) })
          .set(auth)
          .expect(200);
        seen.push(...page.body.data.map((item) => item.occurredAt));
        cursor = page.body.nextCursor;
      } while (cursor);
      expect(seen).toHaveLength(5);
      expect([...seen].sort().reverse()).toEqual(seen);

      const dining = await request(server())
        .get('/v1/transactions')
        .query({ category: 'DINING' })
        .set(auth);
      expect(dining.body.data).toHaveLength(2);
      const search = await request(server())
        .get('/v1/transactions')
        .query({ search: 'nero' })
        .set(auth);
      expect(search.body.data).toHaveLength(2);
      await request(server())
        .get('/v1/transactions')
        .query({ cursor: 'bogus' })
        .set(auth)
        .expect(400);
    });
  });

  describe('tenant isolation', () => {
    it("never exposes or mutates another user's data", async () => {
      const owner = await registerUser(ctx);
      const intruder = await registerUser(ctx);
      const account = await createAccount(ctx, owner.auth);
      const tx = await request(server())
        .post('/v1/transactions')
        .set(owner.auth)
        .send({
          accountId: account.id,
          merchant: 'Secret',
          category: 'HEALTH',
          amountMinor: -500,
        })
        .expect(201);

      await request(server())
        .get(`/v1/accounts/${account.id}`)
        .set(intruder.auth)
        .expect(404);
      await request(server())
        .get(`/v1/transactions/${tx.body.id}`)
        .set(intruder.auth)
        .expect(404);
      await request(server())
        .patch(`/v1/transactions/${tx.body.id}`)
        .set(intruder.auth)
        .send({ note: 'x' })
        .expect(404);
      await request(server())
        .delete(`/v1/transactions/${tx.body.id}`)
        .set(intruder.auth)
        .expect(404);
      await request(server())
        .delete(`/v1/accounts/${account.id}`)
        .set(intruder.auth)
        .expect(404);
      await request(server())
        .post('/v1/transactions')
        .set(intruder.auth)
        .send({
          accountId: account.id,
          merchant: 'Hack',
          category: 'DINING',
          amountMinor: -1,
        })
        .expect(404);

      const list = await request(server())
        .get('/v1/transactions')
        .set(intruder.auth)
        .expect(200);
      expect(list.body.data).toEqual([]);
    });
  });

  describe('budgets, insights and recurring', () => {
    it('computes budget progress from this month’s spending', async () => {
      const { auth } = await registerUser(ctx);
      const account = await createAccount(ctx, auth);
      await request(server())
        .post('/v1/budgets')
        .set(auth)
        .send({ category: 'DINING', limitMinor: 10_000 })
        .expect(201);
      await request(server())
        .post('/v1/budgets')
        .set(auth)
        .send({ category: 'DINING', limitMinor: 5_000 })
        .expect(409);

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
        .get('/v1/budgets')
        .set(auth)
        .expect(200);
      expect(body.data[0]).toMatchObject({
        category: 'DINING',
        spentMinor: 8_500,
        remainingMinor: 1_500,
        percentUsed: 85,
        status: 'warning',
      });
    });

    it('summarises insights', async () => {
      const { auth } = await registerUser(ctx);
      const account = await createAccount(ctx, auth);
      const post = (merchant: string, category: string, amountMinor: number) =>
        request(server())
          .post('/v1/transactions')
          .set(auth)
          .send({ accountId: account.id, merchant, category, amountMinor })
          .expect(201);
      await post('Employer', 'INCOME', 300_000);
      await post('Market', 'GROCERIES', -30_000);
      await post('Cafe', 'DINING', -10_000);

      const { body } = await request(server())
        .get('/v1/insights/summary')
        .set(auth)
        .expect(200);
      expect(body).toMatchObject({
        incomeMinor: 300_000,
        outflowMinor: 40_000,
        netMinor: 260_000,
      });
      expect(body.trend).toHaveLength(12);
      expect(body.topCategories[0]).toMatchObject({
        category: 'GROCERIES',
        spentMinor: 30_000,
        sharePercent: 75,
      });
    });

    it('detects recurring payments from flagged transactions', async () => {
      const { auth } = await registerUser(ctx);
      const account = await createAccount(ctx, auth);
      await request(server())
        .post('/v1/transactions')
        .set(auth)
        .send({
          accountId: account.id,
          merchant: 'Netflix',
          category: 'SUBSCRIPTIONS',
          amountMinor: -1_549,
          isRecurring: true,
        })
        .expect(201);
      const { body } = await request(server())
        .post('/v1/recurring/refresh')
        .set(auth)
        .expect(200);
      expect(body.data).toHaveLength(1);
      expect(body.data[0]).toMatchObject({
        merchant: 'Netflix',
        amountMinor: 1_549,
        direction: 'outflow',
      });
    });
  });

  describe('exports', () => {
    it('streams CSV with formula-injection protection', async () => {
      const { auth } = await registerUser(ctx);
      const account = await createAccount(ctx, auth);
      await request(server())
        .post('/v1/transactions')
        .set(auth)
        .send({
          accountId: account.id,
          merchant: '=cmd|calc',
          category: 'DINING',
          amountMinor: -1_234,
        })
        .expect(201);

      const response = await request(server())
        .get('/v1/exports/transactions.csv')
        .set(auth)
        .expect(200);
      expect(response.headers['content-type']).toContain('text/csv');
      expect(response.headers['content-disposition']).toContain('attachment');
      expect(response.text.split('\n')[0]).toBe(
        'Date,Merchant,Category,Account,Amount,Currency,Note',
      );
      expect(response.text).toContain("'=cmd|calc");
      expect(response.text).toContain(',-12.34,USD,');
    });

    it('renders a PDF report', async () => {
      const { auth } = await registerUser(ctx);
      const response = await request(server())
        .get('/v1/exports/report.pdf')
        .set(auth)
        .buffer(true)
        .parse((res, callback) => {
          const chunks: Buffer[] = [];
          res.on('data', (chunk: Buffer) => chunks.push(chunk));
          res.on('end', () => callback(null, Buffer.concat(chunks)));
        })
        .expect(200);
      expect(response.headers['content-type']).toBe('application/pdf');
      expect((response.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');
    });
  });

  it('reports health', async () => {
    await request(server()).get('/health/live').expect(200);
    const ready = await request(server()).get('/health/ready').expect(200);
    expect(ready.body.status).toBe('ok');
  });
});
