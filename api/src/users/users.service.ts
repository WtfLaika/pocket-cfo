import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';

import { AuthService } from '../auth/auth.service.js';
import { TokenService } from '../auth/token.service.js';
import {
  USER_DELETED_EVENT,
  USER_SESSIONS_ENDED_EVENT,
} from '../common/events.js';
import { lockUserCurrency } from '../common/user-currency.js';
import type { Currency, Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { seedStarterData } from './starter-data.js';
import type { DeleteAccountDto, UpdateProfileDto } from './users.schemas.js';
import { toUserView, type UserView } from './user.view.js';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
    private readonly tokens: TokenService,
    private readonly events: EventEmitter2,
  ) {}

  async getProfile(userId: string): Promise<UserView> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');
    return toUserView(user);
  }

  async updateProfile(
    userId: string,
    dto: UpdateProfileDto,
  ): Promise<UserView> {
    const { onboardingCompleted, ...rest } = dto;
    const user = await this.prisma.$transaction(async (tx) => {
      if (rest.currency) {
        await this.prepareCurrencyChange(tx, userId, rest.currency);
      }
      const updated = await tx.user.update({
        where: { id: userId },
        data: {
          ...rest,
          ...(onboardingCompleted === false && { onboardingCompletedAt: null }),
        },
      });
      if (!onboardingCompleted) return updated;

      // Only the request that flips the flag seeds, even if two race.
      const onboardingCompletedAt = new Date();
      const { count } = await tx.user.updateMany({
        where: { id: userId, onboardingCompletedAt: null },
        data: { onboardingCompletedAt },
      });
      if (count === 0) return updated;

      await seedStarterData(tx, userId, updated.currency);
      return { ...updated, onboardingCompletedAt };
    });
    return toUserView(user);
  }

  /**
   * "Sign out everywhere": ends every session of the user, this one included,
   * and closes their realtime sockets. No re-authentication: it only makes the
   * owner sign in again, and it is what someone does when a device is lost.
   */
  async signOutEverywhere(userId: string): Promise<void> {
    await this.tokens.revokeAll(userId);
    this.events.emit(USER_SESSIONS_ENDED_EVENT, userId);
  }

  /**
   * Permanently deletes the account after the caller confirms their identity.
   * Every table references `users` with ON DELETE CASCADE, so one delete removes
   * the profile, sign-in identities, refresh tokens (the session cannot be
   * refreshed any more), accounts, transactions, budgets, recurring payments and
   * sync history. Queued sync jobs find no account and end quietly.
   */
  async deleteAccount(userId: string, proof: DeleteAccountDto): Promise<void> {
    await this.auth.confirmIdentity(userId, proof);
    const { count } = await this.prisma.user.deleteMany({
      where: { id: userId },
    });
    if (count === 0) throw new NotFoundException('User not found');
    this.events.emit(USER_DELETED_EVENT, userId);
  }

  /**
   * Amounts are stored as minor units with no exchange rate, so the currency is
   * fixed once any exist. Empty accounts hold no amounts and follow the change.
   */
  private async prepareCurrencyChange(
    tx: Prisma.TransactionClient,
    userId: string,
    currency: Currency,
  ): Promise<void> {
    const current = await lockUserCurrency(tx, userId, 'update');
    if (current === currency) return;

    const select = { id: true };
    const hasAmounts =
      (await tx.account.findFirst({
        where: { userId, balanceMinor: { not: 0 } },
        select,
      })) ??
      (await tx.transaction.findFirst({ where: { userId }, select })) ??
      (await tx.budget.findFirst({ where: { userId }, select })) ??
      (await tx.recurringPayment.findFirst({ where: { userId }, select }));
    if (hasAmounts) {
      throw new ConflictException(
        'Currency cannot be changed once financial data exists',
      );
    }
    await tx.account.updateMany({ where: { userId }, data: { currency } });
  }
}
