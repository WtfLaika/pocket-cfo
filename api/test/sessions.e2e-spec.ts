import request from 'supertest';

import { randomUUID } from 'node:crypto';

import { TokenService } from '../src/auth/token.service.js';
import { createTestApp, registerUser, type TestContext } from './helpers.js';

const PASSWORD = 'correct-horse-battery';

describe('sign out everywhere (e2e)', () => {
  let ctx: TestContext;
  beforeAll(async () => {
    ctx = await createTestApp();
  });
  afterAll(() => ctx.app.close());

  const server = () => ctx.app.getHttpServer();

  const login = async (email: string) => {
    const response = await request(server())
      .post('/v1/auth/login')
      .send({ email, password: PASSWORD })
      .expect(200);
    return response.body.tokens as {
      accessToken: string;
      refreshToken: string;
    };
  };

  const refresh = (refreshToken: string) =>
    request(server()).post('/v1/auth/refresh').send({ refreshToken });

  it('ends the sessions on every device, including ones already refreshed', async () => {
    const user = await registerUser(ctx);
    const phone = await login(user.email);
    const tablet = await login(user.email);
    // A device that has refreshed holds a newer token than the one it logged in with.
    const refreshed = (await refresh(tablet.refreshToken).expect(200)).body
      .tokens as {
      refreshToken: string;
    };

    await request(server())
      .delete('/v1/me/sessions')
      .set(user.auth)
      .expect(204);

    for (const refreshToken of [
      user.refreshToken,
      phone.refreshToken,
      refreshed.refreshToken,
    ]) {
      await refresh(refreshToken).expect(401);
    }
    expect(
      await ctx.prisma.refreshToken.count({
        where: { userId: user.userId, revokedAt: null },
      }),
    ).toBe(0);
  });

  it('stops accepting access tokens issued before the sign-out', async () => {
    const user = await registerUser(ctx);
    const phone = await login(user.email);
    const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
    await request(server())
      .get('/v1/me')
      .set(bearer(phone.accessToken))
      .expect(200);

    await request(server())
      .delete('/v1/me/sessions')
      .set(user.auth)
      .expect(204);

    await request(server()).get('/v1/me').set(user.auth).expect(401);
    await request(server())
      .get('/v1/me')
      .set(bearer(phone.accessToken))
      .expect(401);

    // A sign-in after the sign-out gets a token that works.
    const again = await login(user.email);
    await request(server())
      .get('/v1/me')
      .set(bearer(again.accessToken))
      .expect(200);
  });

  it('keeps the account, its data and the ability to sign in again', async () => {
    const user = await registerUser(ctx);

    await request(server())
      .delete('/v1/me/sessions')
      .set(user.auth)
      .expect(204);

    expect(await ctx.prisma.user.count({ where: { id: user.userId } })).toBe(1);
    const again = await login(user.email);
    await refresh(again.refreshToken).expect(200);
  });

  it('revokes a token that a refresh in flight saves while it runs', async () => {
    const user = await registerUser(ctx);
    const tokens = ctx.app.get(TokenService);

    // Stands in for a refresh that holds its lock and has not yet saved the new token.
    let revoked: Promise<void> | undefined;
    const lateTokenHash = `late-${randomUUID()}`;
    await ctx.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${user.userId}::uuid FOR SHARE`;
      revoked = tokens.revokeAll(user.userId);
      await new Promise((resolve) => setTimeout(resolve, 300));
      await tx.refreshToken.create({
        data: {
          userId: user.userId,
          familyId: randomUUID(),
          tokenHash: lateTokenHash,
          expiresAt: new Date(Date.now() + 60_000),
        },
      });
    });
    await revoked;

    const late = await ctx.prisma.refreshToken.findUniqueOrThrow({
      where: { tokenHash: lateTokenHash },
    });
    expect(late.revokedAt).not.toBeNull();
  });

  it("does not touch anyone else's sessions", async () => {
    const user = await registerUser(ctx);
    const other = await registerUser(ctx);

    await request(server())
      .delete('/v1/me/sessions')
      .set(user.auth)
      .expect(204);

    await refresh(other.refreshToken).expect(200);
  });

  it('requires a signed-in caller', async () => {
    await request(server()).delete('/v1/me/sessions').expect(401);
  });
});
