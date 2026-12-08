import type { AddressInfo } from 'node:net';

import { JwtService } from '@nestjs/jwt';
import { io, type Socket } from 'socket.io-client';

import { createTestApp, registerUser, type TestContext } from './helpers.js';

describe('realtime authorization (e2e)', () => {
  let ctx: TestContext;
  let url: string;
  const sockets: Socket[] = [];

  beforeAll(async () => {
    ctx = await createTestApp();
    await ctx.app.listen(0);
    const { port } = ctx.app.getHttpServer().address() as AddressInfo;
    url = `http://localhost:${port}/realtime`;
  });

  afterAll(async () => {
    for (const socket of sockets) socket.close();
    await ctx.app.close();
  });

  const connect = (token: string) => {
    const socket = io(url, { auth: { token }, transports: ['websocket'] });
    sockets.push(socket);
    return socket;
  };

  const next = (socket: Socket, event: string) =>
    new Promise<string>((resolve) => socket.once(event, resolve));

  it('disconnects when the access token expires and refuses it afterwards', async () => {
    const user = await registerUser(ctx);
    const token = await ctx.app
      .get(JwtService)
      .signAsync({ sub: user.userId }, { expiresIn: 2 });

    const socket = connect(token);
    await next(socket, 'connect');
    expect(await next(socket, 'disconnect')).toBe('io server disconnect');

    const retry = connect(token);
    const error = (await next(retry, 'connect_error')) as unknown as Error;
    expect(error.message).toBe('unauthorized');
  }, 10_000);

  it('stays connected while the access token is valid', async () => {
    const user = await registerUser(ctx);
    const socket = connect(user.accessToken);
    await next(socket, 'connect');

    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(socket.connected).toBe(true);
  });
});
