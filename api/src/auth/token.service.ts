import { createHash, randomBytes, randomUUID } from 'node:crypto';

import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';

import type { Env } from '../config/env.js';
import { PrismaService } from '../prisma/prisma.service.js';

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  /** Access token lifetime in seconds. */
  expiresIn: number;
}

interface AccessClaims {
  sub: string;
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
  issue(userId: string, userAgent?: string): Promise<TokenPair> {
    return this.issuePair(this.prisma, userId, randomUUID(), userAgent);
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

  async verifyAccessToken(
    token: string,
  ): Promise<{ userId: string; expiresAt: Date }> {
    try {
      const claims = await this.jwt.verifyAsync<AccessClaims>(token);
      if (!claims.sub) throw new Error('missing subject');
      if (!claims.exp) throw new Error('missing expiry');
      return { userId: claims.sub, expiresAt: new Date(claims.exp * 1000) };
    } catch {
      throw new UnauthorizedException('Invalid or expired access token');
    }
  }

  async deleteExpired(): Promise<number> {
    const { count } = await this.prisma.refreshToken.deleteMany({
      where: { expiresAt: { lt: new Date() } },
    });
    return count;
  }

  private async issuePair(
    db: Pick<PrismaService, 'refreshToken'>,
    userId: string,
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

    const accessToken = await this.jwt.signAsync({ sub: userId });
    const decoded = this.jwt.decode<{ iat: number; exp: number }>(accessToken);
    return { accessToken, refreshToken, expiresIn: decoded.exp - decoded.iat };
  }
}
