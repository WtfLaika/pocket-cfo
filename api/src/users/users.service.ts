import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { lockUserCurrency } from '../common/user-currency.js';
import type { Currency, Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { seedStarterData } from './starter-data.js';
import type { UpdateProfileDto } from './users.schemas.js';
import { toUserView, type UserView } from './user.view.js';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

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
