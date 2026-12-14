import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service.js';
import { toUserView, type UserView } from '../users/user.view.js';
import type { LoginDto, RegisterDto } from './auth.schemas.js';
import { GoogleIdTokenVerifier } from './google-id-token.verifier.js';
import { PasswordService } from './password.service.js';
import { TokenService, type TokenPair } from './token.service.js';

export interface AuthResult {
  user: UserView;
  tokens: TokenPair;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly tokens: TokenService,
    private readonly google: GoogleIdTokenVerifier,
  ) {}

  async register(dto: RegisterDto, userAgent?: string): Promise<AuthResult> {
    const existing = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });
    if (existing) throw new ConflictException('Email is already registered');

    const user = await this.prisma.user.create({
      data: {
        email: dto.email,
        passwordHash: await this.passwords.hash(dto.password),
        displayName: dto.displayName,
        currency: dto.currency,
        locale: dto.locale,
      },
    });
    return {
      user: toUserView(user),
      tokens: await this.tokens.issue(user.id, userAgent),
    };
  }

  async login(dto: LoginDto, userAgent?: string): Promise<AuthResult> {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });
    const valid = await this.passwords.verify(
      user?.passwordHash ?? null,
      dto.password,
    );
    if (!user || !valid)
      throw new UnauthorizedException('Invalid email or password');

    return {
      user: toUserView(user),
      tokens: await this.tokens.issue(user.id, userAgent),
    };
  }

  /**
   * Signing in never creates an account on its own: an unknown Google user gets
   * a 404 so the app can send them to "create account". The sign-up screen
   * passes `createAccount` once they choose to register.
   */
  async loginWithGoogle(
    idToken: string,
    createAccount: boolean,
    userAgent?: string,
  ): Promise<AuthResult> {
    const identity = await this.google.verify(idToken);

    const linked = await this.prisma.authIdentity.findUnique({
      where: {
        provider_subject: { provider: 'GOOGLE', subject: identity.subject },
      },
      include: { user: true },
    });

    let user = linked?.user;
    if (!user) {
      const sameEmail = await this.prisma.user.findUnique({
        where: { email: identity.email },
      });
      // Linking by email is only safe when Google vouches for the address.
      if (sameEmail && !identity.emailVerified) {
        throw new UnauthorizedException('Google email is not verified');
      }
      if (!sameEmail && !createAccount) {
        throw new NotFoundException(
          'No account for this Google user. Create an account first.',
        );
      }
      // Registration does not verify addresses, so the password on this account
      // may have been set by someone other than the mailbox owner. Google has now
      // vouched for the owner, so the account is theirs: end every session it
      // already has, which cuts off anyone who registered it first. This runs
      // before the link so a failure here is retried by the next sign-in.
      if (sameEmail?.passwordHash) {
        await this.tokens.revokeAll(sameEmail.id);
      }
      user = await this.prisma.$transaction(async (tx) => {
        const owner =
          sameEmail ??
          (await tx.user.create({
            data: {
              email: identity.email,
              displayName: identity.name ?? identity.email.split('@')[0]!,
            },
          }));
        await tx.authIdentity.create({
          data: {
            userId: owner.id,
            provider: 'GOOGLE',
            subject: identity.subject,
            email: identity.email,
          },
        });
        return owner;
      });
    }

    return {
      user: toUserView(user),
      tokens: await this.tokens.issue(user.id, userAgent),
    };
  }

  async refresh(refreshToken: string, userAgent?: string): Promise<AuthResult> {
    const { userId, tokens } = await this.tokens.rotate(
      refreshToken,
      userAgent,
    );
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new UnauthorizedException('Invalid refresh token');
    return { user: toUserView(user), tokens };
  }

  logout(refreshToken: string): Promise<void> {
    return this.tokens.revoke(refreshToken);
  }

  /**
   * Asks a signed-in caller to prove who they are again before something that
   * cannot be undone. Either proof works: the account's password, or a fresh
   * Google ID token for the Google identity linked to this very account.
   * Answers 403, not 401: the client treats a 401 as an expired session.
   */
  async confirmIdentity(
    userId: string,
    proof: { password?: string; idToken?: string },
  ): Promise<void> {
    if (proof.password !== undefined) {
      const user = await this.prisma.user.findUnique({
        where: { id: userId },
        select: { passwordHash: true },
      });
      // Verified even without a hash, so timing does not reveal the account type.
      if (await this.passwords.verify(user?.passwordHash ?? null, proof.password))
        return;
    }
    if (proof.idToken !== undefined) {
      const identity = await this.google
        .verify(proof.idToken)
        .catch(() => null);
      if (identity) {
        const linked = await this.prisma.authIdentity.findUnique({
          where: {
            provider_subject: { provider: 'GOOGLE', subject: identity.subject },
          },
          select: { userId: true },
        });
        if (linked?.userId === userId) return;
      }
    }
    throw new ForbiddenException('Could not confirm your identity');
  }
}
