import { createHash, randomBytes, randomUUID } from 'node:crypto';

import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';

import type { Env } from '../config/env.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  /** Access token lifetime in seconds. */
  expiresIn: number;
}

interface AccessClaims {
  sub: string;
  /** The user's `sessionsVersion` when the token was issued; absent on tokens from before it existed. */
  ver?: number;
  /** Expiry in seconds since the epoch. */
  exp: number;
}

const hashToken = (token: string) =>
  createHash('sha256').update(token).digest('hex');

@Injectable()
export class TokenService {
  private readonly refreshTtlMs: number;

  constructor(
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
    config: ConfigService<Env, true>,
  ) {
    this.refreshTtlMs =
      config.get('REFRESH_TOKEN_TTL_DAYS', { infer: true }) *
      24 *
      60 *
      60 *
      1000;
  }

  /** Starts a new refresh-token family (a fresh login). */
  async issue(userId: string, userAgent?: string): Promise<TokenPair> {
    return this.prisma.$transaction(async (tx) => {
      // Shared lock, like a rotation: a sign-out everywhere in flight finishes
      // first, so this login cannot slip a session in behind it.
      const version = await this.lockUserSessions(tx, userId, 'share');
      if (version === undefined) throw new UnauthorizedException();
      return this.issuePair(tx, userId, version, randomUUID(), userAgent);
    });
  }

  /**
   * Single-use rotation. Presenting a token that was already used (or revoked)
   * is treated as theft: the whole family is revoked so both the attacker and
   * the victim must sign in again.
   */
  async rotate(
    rawToken: string,
    userAgent?: string,
  ): Promise<{ userId: string; tokens: TokenPair }> {
    const now = new Date();
    const outcome = await this.prisma.$transaction(async (tx) => {
      const stored = await tx.refreshToken.findUnique({
        where: { tokenHash: hashToken(rawToken) },
      });
      if (!stored || stored.expiresAt <= now)
        return { status: 'invalid' as const };

      // Wait for any "sign out everywhere" in flight. Without this, revokeAll
      // could sweep the user's tokens between our claim and the insert of the
      // new token below, and that new token would outlive the revocation. The
      // claim that follows runs after the lock, so it sees the revocation.
      const version = await this.lockUserSessions(tx, stored.userId, 'share');
      if (version === undefined) return { status: 'invalid' as const };

      // Atomic claim: only one concurrent caller can flip usedAt from null.
      const claimed = await tx.refreshToken.updateMany({
        where: { id: stored.id, usedAt: null, revokedAt: null },
        data: { usedAt: now },
      });
      if (claimed.count === 0) {
        await tx.refreshToken.updateMany({
          where: { familyId: stored.familyId, revokedAt: null },
          data: { revokedAt: now },
        });
        return { status: 'reused' as const };
      }

      const tokens = await this.issuePair(
        tx,
        stored.userId,
        version,
        stored.familyId,
        userAgent,
      );
      return { status: 'ok' as const, userId: stored.userId, tokens };
    });

    if (outcome.status !== 'ok') {
      throw new UnauthorizedException('Invalid refresh token');
    }
    return { userId: outcome.userId, tokens: outcome.tokens };
  }

  /** Ends the session by revoking the token's whole family. Unknown tokens are ignored. */
  async revoke(rawToken: string): Promise<void> {
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: hashToken(rawToken) },
    });
    if (!stored) return;
    await this.prisma.refreshToken.updateMany({
      where: { familyId: stored.familyId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  /**
   * Ends every session of the user, on all devices: each refresh token, whether
   * it has been used or not, stops working, and so does every access token
   * issued so far (the user's `sessionsVersion` moves on).
   */
  async revokeAll(userId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      // Exclusive lock: waits for rotations in flight (they hold it shared and
      // commit their new token first) and makes later ones wait until this
      // revocation is committed, so no token can be issued behind its back.
      await this.lockUserSessions(tx, userId, 'update');
      await tx.user.update({
        where: { id: userId },
        data: { sessionsVersion: { increment: 1 } },
      });
      await tx.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    });
  }

  /**
   * Checks the signature and expiry, then that the account still exists and has
   * not signed out everywhere since the token was issued. That is one primary-key
   * read per authenticated request and socket handshake; it is what lets a
   * deletion or a sign-out cut off the 15-minute access token.
   */
  async verifyAccessToken(
    token: string,
  ): Promise<{ userId: string; expiresAt: Date }> {
    let claims: AccessClaims;
    try {
      claims = await this.jwt.verifyAsync<AccessClaims>(token);
      if (!claims.sub) throw new Error('missing subject');
      if (!claims.exp) throw new Error('missing expiry');
    } catch {
      throw new UnauthorizedException('Invalid or expired access token');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: claims.sub },
      select: { sessionsVersion: true },
    });
    if (!user || user.sessionsVersion !== (claims.ver ?? 0)) {
      throw new UnauthorizedException('Invalid or expired access token');
    }
    return { userId: claims.sub, expiresAt: new Date(claims.exp * 1000) };
  }

  async deleteExpired(): Promise<number> {
    const { count } = await this.prisma.refreshToken.deleteMany({
      where: { expiresAt: { lt: new Date() } },
    });
    return count;
  }

  /**
   * Serializes token issuing against revokeAll on the user's row: rotations and
   * logins share the lock and so do not block each other, revokeAll takes it
   * exclusively. Returns the user's `sessionsVersion`, or undefined when the
   * account no longer exists.
   */
  private async lockUserSessions(
    tx: Prisma.TransactionClient,
    userId: string,
    mode: 'share' | 'update',
  ): Promise<number | undefined> {
    // Prisma has no query option for row locks.
    const rows =
      mode === 'update'
        ? await tx.$queryRaw<{ sessionsVersion: number }[]>`
            SELECT "sessionsVersion" FROM users WHERE id = ${userId}::uuid FOR UPDATE`
        : await tx.$queryRaw<{ sessionsVersion: number }[]>`
            SELECT "sessionsVersion" FROM users WHERE id = ${userId}::uuid FOR SHARE`;
    return rows[0]?.sessionsVersion;
  }

  private async issuePair(
    db: Pick<Prisma.TransactionClient, 'refreshToken'>,
    userId: string,
    sessionsVersion: number,
    familyId: string,
    userAgent?: string,
  ): Promise<TokenPair> {
    const refreshToken = randomBytes(48).toString('base64url');
    await db.refreshToken.create({
      data: {
        userId,
        familyId,
        tokenHash: hashToken(refreshToken),
        expiresAt: new Date(Date.now() + this.refreshTtlMs),
        userAgent: userAgent?.slice(0, 255),
      },
    });

    const accessToken = await this.jwt.signAsync({
      sub: userId,
      ver: sessionsVersion,
    });
    const decoded = this.jwt.decode<{ iat: number; exp: number }>(accessToken);
    return { accessToken, refreshToken, expiresIn: decoded.exp - decoded.iat };
  }
}
