import { io, type Socket } from 'socket.io-client';
import request from 'supertest';

import {
  createAccount,
  createTestApp,
  registerUser,
  waitFor,
  type TestContext,
} from './helpers.js';

describe('sync (e2e)', () => {
  let ctx: TestContext;
  beforeAll(async () => {
    ctx = await createTestApp();
    await ctx.app.listen(0);
  });
  afterAll(() => ctx.app.close());

  const server = () => ctx.app.getHttpServer();
  const status = async (auth: Record<string, string>) =>
    (await request(server()).get('/v1/sync/status').set(auth).expect(200))
      .body as {
      overall: string;
      data: { state: string; detail: string | null; count: number | null }[];
    };

  it('imports bank activity, updates the balance and pushes realtime events', async () => {
    const user = await registerUser(ctx);
    const account = await createAccount(ctx, user.auth, {
      balanceMinor: 100_000,
    });
    ctx.bank.mode = 'ok';

    const { port } = server().address() as { port: number };
    const socket: Socket = io(`http://localhost:${port}/realtime`, {
      auth: { token: user.accessToken },
      transports: ['websocket'],
    });
    const received: string[] = [];
    socket.on('transaction.created', () =>
      received.push('transaction.created'),
    );
    socket.on('account.synced', () => received.push('account.synced'));
    await waitFor(async () => socket.connected);

    await request(server()).post('/v1/sync').set(user.auth).expect(202);
    const done = await waitFor(async () => {
      const current = await status(user.auth);
      return current.data[0]?.detail === 'NEW_TRANSACTIONS' &&
        current.overall === 'SYNCED'
        ? current
        : undefined;
    });
    expect(done.data[0]).toMatchObject({ state: 'SYNCED', count: 2 });

    const refreshed = await request(server())
      .get(`/v1/accounts/${account.id}`)
      .set(user.auth)
      .expect(200);
    expect(refreshed.body.balanceMinor).toBe(100_000 - 450 - 1_250);

    await waitFor(async () => received.includes('account.synced'));
    expect(
      received.filter((name) => name === 'transaction.created'),
    ).toHaveLength(2);
    socket.close();
  });

  it('marks the account FAILED after the retries are exhausted', async () => {
    const user = await registerUser(ctx);
    const account = await createAccount(ctx, user.auth);
    ctx.bank.mode = 'fail';

    await request(server())
      .post(`/v1/sync/accounts/${account.id}`)
      .set(user.auth)
      .expect(202);
    const failed = await waitFor(async () => {
      const current = await status(user.auth);
      return current.overall === 'FAILED' ? current : undefined;
    });
    expect(failed.data[0]).toMatchObject({
      state: 'FAILED',
      detail: 'CONNECTION_ERROR',
    });
    ctx.bank.mode = 'ok';
  });

  it('rejects unauthenticated realtime connections and unknown accounts', async () => {
    const { port } = server().address() as { port: number };
    const socket = io(`http://localhost:${port}/realtime`, {
      auth: { token: 'nope' },
      transports: ['websocket'],
      reconnection: false,
    });
    const message = await new Promise<string>((resolve) =>
      socket.on('connect_error', (error) => resolve(error.message)),
    );
    expect(message).toBe('unauthorized');
    socket.close();

    const user = await registerUser(ctx);
    await request(server())
      .post('/v1/sync/accounts/00000000-0000-4000-8000-000000000000')
      .set(user.auth)
      .expect(404);
  });
});
