import {
  ConflictException,
  Injectable,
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

  async loginWithGoogle(
    idToken: string,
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
      // Linking by email is only safe when Google vouches for the address;
      // otherwise an attacker could pre-register a victim's email.
      if (sameEmail && !identity.emailVerified) {
        throw new UnauthorizedException('Google email is not verified');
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
}
