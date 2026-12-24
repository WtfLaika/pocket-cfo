import { EventEmitter2 } from '@nestjs/event-emitter';
import request from 'supertest';

import { RecurringRunnerService } from '../src/recurring/recurring-runner.service.js';
import {
  createAccount,
  createTestApp,
  registerUser,
  type TestContext,
} from './helpers.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const dateOnly = (date: Date) => date.toISOString().slice(0, 10);
const startOfToday = () => new Date(`${dateOnly(new Date())}T00:00:00.000Z`);
const daysFromToday = (days: number) =>
  dateOnly(new Date(startOfToday().getTime() + days * DAY_MS));

describe('recurring payments (e2e)', () => {
  let ctx: TestContext;
  beforeAll(async () => {
    ctx = await createTestApp();
  });
  afterAll(() => ctx.app.close());

  const server = () => ctx.app.getHttpServer();
  const runner = () => ctx.app.get(RecurringRunnerService);

  const setup = async () => {
    const { auth, userId } = await registerUser(ctx);
    const account = await createAccount(ctx, auth);
    return { auth, userId, account };
  };

  const schedule = (
    auth: Record<string, string>,
    accountId: string,
    overrides: Record<string, unknown> = {},
  ) =>
    request(server())
      .post('/v1/recurring')
      .set(auth)
      .send({
        accountId,
        merchant: 'Gym',
        category: 'HEALTH',
        amountMinor: -4_500,
        cadence: 'MONTHLY',
        startDate: daysFromToday(5),
        ...overrides,
      });

  const transactionsOf = async (auth: Record<string, string>) =>
    (await request(server()).get('/v1/transactions').set(auth).expect(200)).body
      .data as {
      merchant: string;
      amountMinor: number;
      occurredAt: string;
      source: string;
      isRecurring: boolean;
    }[];

  const balanceOf = async (auth: Record<string, string>, accountId: string) =>
    (
      (await request(server()).get('/v1/accounts').set(auth).expect(200)).body
        .data as { id: string; balanceMinor: number }[]
    ).find((account) => account.id === accountId)!.balanceMinor;

  describe('create', () => {
    it('schedules a payment and lists it as scheduled', async () => {
      const { auth, account } = await setup();
      const { body } = await schedule(auth, account.id).expect(201);
      expect(body).toMatchObject({
        merchant: 'Gym',
        category: 'HEALTH',
        cadence: 'MONTHLY',
        amountMinor: 4_500,
        direction: 'outflow',
        source: 'SCHEDULED',
        accountId: account.id,
        lastPostedAt: null,
        nextDate: `${daysFromToday(5)}T00:00:00.000Z`,
      });

      const list = await request(server()).get('/v1/recurring').set(auth);
      expect(list.body.data).toHaveLength(1);
    });

    it('does not post anything before the first due date', async () => {
      const { auth, account } = await setup();
      await schedule(auth, account.id).expect(201);
      await runner().runDue();
      expect(await transactionsOf(auth)).toHaveLength(0);
      expect(await balanceOf(auth, account.id)).toBe(100_000);
    });

    it('rejects invalid input', async () => {
      const { auth, account } = await setup();
      const bad = (overrides: Record<string, unknown>) =>
        schedule(auth, account.id, overrides).expect(400);
      await bad({ amountMinor: 0 });
      await bad({ amountMinor: -10.5 });
      await bad({ cadence: 'DAILY' });
      await bad({ startDate: '2026-13-40' });
      await bad({ startDate: '2026-01-05T10:00:00Z' });
      await bad({ startDate: daysFromToday(-2) }); // in the past
      await bad({ category: 'GROCERIES', amountMinor: 4_500 }); // a payment must be negative
      await bad({ category: 'INCOME', amountMinor: -4_500 }); // income must be positive
      await bad({ merchant: '   ' });
    });

    it('requires an account that belongs to the user', async () => {
      const { auth } = await setup();
      const other = await setup();
      await schedule(auth, other.account.id).expect(404);
    });

    it("accepts yesterday in UTC, which is still today in the Americas' evening", async () => {
      const { auth, account } = await setup();
      await schedule(auth, account.id, {
        startDate: daysFromToday(-1),
      }).expect(201);
    });

    it('allows several scheduled payments for one merchant, whatever the case', async () => {
      const { auth, account } = await setup();
      await schedule(auth, account.id, { cadence: 'MONTHLY' }).expect(201);
      await schedule(auth, account.id, { cadence: 'YEARLY' }).expect(201);
      await schedule(auth, account.id, { merchant: 'gym' }).expect(201);

      const list = await request(server()).get('/v1/recurring').set(auth);
      expect(list.body.data).toHaveLength(3);
    });

    it('needs authentication', async () => {
      await request(server()).post('/v1/recurring').send({}).expect(401);
      await request(server()).get('/v1/recurring').expect(401);
    });
  });

  describe('update, skip and delete', () => {
    it('edits fields and restarts the schedule when the date or cadence changes', async () => {
      const { auth, account } = await setup();
      const { id } = (await schedule(auth, account.id).expect(201)).body;
      const { body } = await request(server())
        .patch(`/v1/recurring/${id}`)
        .set(auth)
        .send({
          amountMinor: -5_000,
          cadence: 'WEEKLY',
          nextDate: daysFromToday(9),
        })
        .expect(200);
      expect(body).toMatchObject({
        amountMinor: 5_000,
        cadence: 'WEEKLY',
        nextDate: `${daysFromToday(9)}T00:00:00.000Z`,
      });

      await request(server())
        .post(`/v1/recurring/${id}/skip`)
        .set(auth)
        .expect(200)
        .expect(({ body: skipped }) =>
          expect(skipped.nextDate).toBe(`${daysFromToday(16)}T00:00:00.000Z`),
        );
    });

    it('validates updates', async () => {
      const { auth, account } = await setup();
      const { id } = (await schedule(auth, account.id).expect(201)).body;
      const patch = (body: Record<string, unknown>) =>
        request(server()).patch(`/v1/recurring/${id}`).set(auth).send(body);
      await patch({}).expect(400);
      await patch({ unknown: 1 }).expect(400);
      await patch({ amountMinor: 100 }).expect(400); // outflow must stay negative
      await patch({ category: 'INCOME' }).expect(400); // would make a -4500 income
      await patch({ nextDate: daysFromToday(-3) }).expect(400);
      await request(server())
        .patch('/v1/recurring/not-a-uuid')
        .set(auth)
        .send({ merchant: 'x' })
        .expect(400);
    });

    it('skipping posts nothing and keeps the balance', async () => {
      const { auth, account } = await setup();
      const { id } = (
        await schedule(auth, account.id, {
          startDate: daysFromToday(0),
        }).expect(201)
      ).body;
      await request(server())
        .post(`/v1/recurring/${id}/skip`)
        .set(auth)
        .expect(200);
      await runner().runDue();
      expect(await transactionsOf(auth)).toHaveLength(0);
      expect(await balanceOf(auth, account.id)).toBe(100_000);
    });

    it('deletes a payment but keeps the transactions it already posted', async () => {
      const { auth, account } = await setup();
      const { id } = (
        await schedule(auth, account.id, {
          startDate: daysFromToday(0),
        }).expect(201)
      ).body;
      await runner().runDue();
      await request(server())
        .delete(`/v1/recurring/${id}`)
        .set(auth)
        .expect(204);
      await request(server())
        .delete(`/v1/recurring/${id}`)
        .set(auth)
        .expect(404);
      expect(await transactionsOf(auth)).toHaveLength(1);
      expect(await balanceOf(auth, account.id)).toBe(95_500);
    });

    it("hides other users' payments", async () => {
      const owner = await setup();
      const intruder = await setup();
      const { id } = (await schedule(owner.auth, owner.account.id).expect(201))
        .body;
      for (const call of [
        request(server()).patch(`/v1/recurring/${id}`).send({ merchant: 'x' }),
        request(server()).delete(`/v1/recurring/${id}`),
        request(server()).post(`/v1/recurring/${id}/skip`),
      ]) {
        await call.set(intruder.auth).expect(404);
      }
      const list = await request(server())
        .get('/v1/recurring')
        .set(intruder.auth);
      expect(list.body.data).toEqual([]);
      const stillThere = await request(server())
        .get('/v1/recurring')
        .set(owner.auth);
      expect(stillThere.body.data).toHaveLength(1);
    });

    it('cannot change detected payments', async () => {
      const { auth, userId } = await setup();
      const detected = await ctx.prisma.recurringPayment.create({
        data: {
          userId,
          merchant: 'Netflix',
          category: 'SUBSCRIPTIONS',
          amountMinor: -1_549n,
          nextDate: new Date(),
          source: 'DETECTED',
        },
      });
      for (const call of [
        request(server())
          .patch(`/v1/recurring/${detected.id}`)
          .send({ merchant: 'x' }),
        request(server()).delete(`/v1/recurring/${detected.id}`),
        request(server()).post(`/v1/recurring/${detected.id}/skip`),
      ]) {
        await call.set(auth).expect(400);
      }
    });
  });

  describe('posting due payments', () => {
    it('posts a due payment once and advances the schedule', async () => {
      const { auth, account } = await setup();
      const created = (
        await schedule(auth, account.id, {
          merchant: 'Rent',
          category: 'UTILITIES',
          amountMinor: -90_000,
          cadence: 'WEEKLY',
          startDate: daysFromToday(0),
        }).expect(201)
      ).body;

      const created$ = vi.fn();
      ctx.app.get(EventEmitter2).on('transaction.created', created$);

      expect(await runner().runDue()).toBeGreaterThanOrEqual(1);
      // Running again must not post the same due date twice.
      await runner().runDue();

      const transactions = await transactionsOf(auth);
      expect(transactions).toHaveLength(1);
      expect(transactions[0]).toMatchObject({
        merchant: 'Rent',
        amountMinor: -90_000,
        source: 'RECURRING',
        isRecurring: true,
        occurredAt: `${daysFromToday(0)}T00:00:00.000Z`,
      });
      expect(await balanceOf(auth, account.id)).toBe(10_000);
      expect(created$).toHaveBeenCalledWith(
        expect.objectContaining({
          payload: expect.objectContaining({ merchant: 'Rent' }),
        }),
      );

      const [view] = (await request(server()).get('/v1/recurring').set(auth))
        .body.data;
      expect(view.id).toBe(created.id);
      expect(view.nextDate).toBe(`${daysFromToday(7)}T00:00:00.000Z`);
      expect(view.lastPostedAt).not.toBeNull();
      ctx.app.get(EventEmitter2).off('transaction.created', created$);
    });

    it('credits an income payment', async () => {
      const { auth, account } = await setup();
      await schedule(auth, account.id, {
        merchant: 'Salary',
        category: 'INCOME',
        amountMinor: 250_000,
        startDate: daysFromToday(0),
      }).expect(201);
      await runner().runDue();
      expect(await balanceOf(auth, account.id)).toBe(350_000);
    });

    it('catches up missed occurrences, at most 12 per run', async () => {
      const { auth, account, userId } = await setup();
      const anchor = new Date(startOfToday().getTime() - 20 * 7 * DAY_MS);
      const payment = await ctx.prisma.recurringPayment.create({
        data: {
          userId,
          accountId: account.id,
          merchant: 'Cleaner',
          category: 'UTILITIES',
          amountMinor: -1_000n,
          cadence: 'WEEKLY',
          source: 'SCHEDULED',
          anchorDate: anchor,
          nextDate: anchor,
        },
      });

      await runner().runDue();
      expect(await transactionsOf(auth)).toHaveLength(12);
      expect(await balanceOf(auth, account.id)).toBe(100_000 - 12_000);

      // The remaining 8 past dates plus today's follow on the next run.
      await runner().runDue();
      const all = await ctx.prisma.transaction.findMany({
        where: { recurringPaymentId: payment.id },
        orderBy: { occurredAt: 'asc' },
      });
      expect(all).toHaveLength(21);
      expect(
        new Set(all.map((row) => row.recurringDueDate?.toISOString())).size,
      ).toBe(21);
      const after = await ctx.prisma.recurringPayment.findUniqueOrThrow({
        where: { id: payment.id },
      });
      expect(after.nextDate.getTime()).toBe(
        startOfToday().getTime() + 7 * DAY_MS,
      );
    });

    it('does not post twice when two runs overlap', async () => {
      const { auth, account } = await setup();
      await schedule(auth, account.id, { startDate: daysFromToday(0) }).expect(
        201,
      );
      await Promise.all([runner().runDue(), runner().runDue()]);
      expect(await transactionsOf(auth)).toHaveLength(1);
      expect(await balanceOf(auth, account.id)).toBe(95_500);
    });

    it('stops with the account', async () => {
      const { auth, account } = await setup();
      await schedule(auth, account.id).expect(201);
      await request(server())
        .delete(`/v1/accounts/${account.id}`)
        .set(auth)
        .expect(204);
      const list = await request(server()).get('/v1/recurring').set(auth);
      expect(list.body.data).toEqual([]);
    });
  });

  describe('creating a transaction that repeats', () => {
    const post = (
      auth: Record<string, string>,
      accountId: string,
      overrides: Record<string, unknown> = {},
    ) =>
      request(server())
        .post('/v1/transactions')
        .set(auth)
        .send({
          accountId,
          merchant: 'Gym',
          category: 'HEALTH',
          amountMinor: -4_500,
          recurring: { cadence: 'MONTHLY', nextDate: daysFromToday(30) },
          ...overrides,
        });

    it('records the transaction now and schedules the next one', async () => {
      const { auth, account } = await setup();
      const { body } = await post(auth, account.id).expect(201);
      expect(body).toMatchObject({ merchant: 'Gym', isRecurring: true });

      expect(await transactionsOf(auth)).toHaveLength(1);
      expect(await balanceOf(auth, account.id)).toBe(95_500);
      const list = await request(server()).get('/v1/recurring').set(auth);
      expect(list.body.data).toHaveLength(1);
      expect(list.body.data[0]).toMatchObject({
        merchant: 'Gym',
        source: 'SCHEDULED',
        cadence: 'MONTHLY',
        amountMinor: 4_500,
        nextDate: `${daysFromToday(30)}T00:00:00.000Z`,
      });

      // The recorded transaction is not posted a second time.
      await runner().runDue();
      expect(await transactionsOf(auth)).toHaveLength(1);
    });

    it('records nothing when the schedule is rejected', async () => {
      const { auth, account } = await setup();
      await post(auth, account.id, {
        recurring: { cadence: 'MONTHLY', nextDate: daysFromToday(-2) },
      }).expect(400);
      await post(auth, account.id, {
        recurring: { cadence: 'DAILY', nextDate: daysFromToday(2) },
      }).expect(400);
      // Fine as a transaction, but a schedule must be negative outside Income.
      // It is only checked after the transaction row was written.
      await post(auth, account.id, {
        category: 'GROCERIES',
        amountMinor: 4_500,
      }).expect(400);

      expect(await transactionsOf(auth)).toHaveLength(0);
      expect(await balanceOf(auth, account.id)).toBe(100_000);
      const list = await request(server()).get('/v1/recurring').set(auth);
      expect(list.body.data).toEqual([]);
    });

    it('can repeat a merchant that already has a scheduled payment', async () => {
      const { auth, account } = await setup();
      await post(auth, account.id).expect(201);
      await post(auth, account.id, {
        recurring: { cadence: 'YEARLY', nextDate: daysFromToday(300) },
      }).expect(201);

      expect(await transactionsOf(auth)).toHaveLength(2);
      const list = await request(server()).get('/v1/recurring').set(auth);
      expect(list.body.data).toHaveLength(2);
    });

    it('still creates a plain transaction without a schedule', async () => {
      const { auth, account } = await setup();
      await post(auth, account.id, { recurring: undefined }).expect(201);
      const list = await request(server()).get('/v1/recurring').set(auth);
      expect(list.body.data).toEqual([]);
    });
  });

  describe('detection', () => {
    it('leaves scheduled payments alone and does not detect their merchant again', async () => {
      const { auth, account } = await setup();
      await schedule(auth, account.id, {
        merchant: 'Netflix',
        category: 'SUBSCRIPTIONS',
        amountMinor: -1_549,
        startDate: daysFromToday(0),
      }).expect(201);
      await runner().runDue();

      // A flagged charge of another merchant is detected as usual.
      await request(server())
        .post('/v1/transactions')
        .set(auth)
        .send({
          accountId: account.id,
          merchant: 'Spotify',
          category: 'SUBSCRIPTIONS',
          amountMinor: -999,
          isRecurring: true,
        })
        .expect(201);

      const { body } = await request(server())
        .post('/v1/recurring/refresh')
        .set(auth)
        .expect(200);
      const bySource = (source: string) =>
        body.data.filter((item: { source: string }) => item.source === source);
      expect(
        bySource('SCHEDULED').map(
          (item: { merchant: string }) => item.merchant,
        ),
      ).toEqual(['Netflix']);
      expect(
        bySource('DETECTED').map((item: { merchant: string }) => item.merchant),
      ).toEqual(['Spotify']);
    });

    it('keeps one detected row per merchant however often it refreshes', async () => {
      const { auth, account } = await setup();
      for (const merchant of ['Netflix', 'netflix ']) {
        await request(server())
          .post('/v1/transactions')
          .set(auth)
          .send({
            accountId: account.id,
            merchant,
            category: 'SUBSCRIPTIONS',
            amountMinor: -1_549,
            isRecurring: true,
          })
          .expect(201);
      }
      for (let run = 0; run < 3; run += 1) {
        await request(server())
          .post('/v1/recurring/refresh')
          .set(auth)
          .expect(200);
      }
      const list = await request(server()).get('/v1/recurring').set(auth);
      expect(list.body.data).toHaveLength(1);
      expect(list.body.data[0].source).toBe('DETECTED');
    });

    it('drops the detected twin when a scheduled payment is created', async () => {
      const { auth, account } = await setup();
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
      await request(server())
        .post('/v1/recurring/refresh')
        .set(auth)
        .expect(200);

      await schedule(auth, account.id, {
        merchant: 'netflix',
        category: 'SUBSCRIPTIONS',
      }).expect(201);
      const list = await request(server()).get('/v1/recurring').set(auth);
      expect(list.body.data).toHaveLength(1);
      expect(list.body.data[0].source).toBe('SCHEDULED');
    });
  });
});
