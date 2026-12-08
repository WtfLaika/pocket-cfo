import { Injectable, NotFoundException } from '@nestjs/common';

import { toMinorNumber } from '../common/money/money.js';
import { toMinorBigInt } from '../common/money/money.js';
import { lockUserCurrency } from '../common/user-currency.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { toAccountView, type AccountView } from './account.view.js';
import type { CreateAccountDto, UpdateAccountDto } from './accounts.schemas.js';

export interface AccountsSummary {
  currency: string;
  assetsMinor: number;
  liabilitiesMinor: number;
  netWorthMinor: number;
}

@Injectable()
export class AccountsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string): Promise<AccountView[]> {
    const accounts = await this.prisma.account.findMany({
      where: { userId },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    return accounts.map(toAccountView);
  }

  async get(userId: string, id: string): Promise<AccountView> {
    const account = await this.prisma.account.findFirst({
      where: { id, userId },
    });
    if (!account) throw new NotFoundException('Account not found');
    return toAccountView(account);
  }

  async summary(userId: string): Promise<AccountsSummary> {
    const [user, assets, liabilities] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({
        where: { id: userId },
        select: { currency: true },
      }),
      this.prisma.account.aggregate({
        where: { userId, balanceMinor: { gte: 0 } },
        _sum: { balanceMinor: true },
      }),
      this.prisma.account.aggregate({
        where: { userId, balanceMinor: { lt: 0 } },
        _sum: { balanceMinor: true },
      }),
    ]);
    const assetsMinor = assets._sum.balanceMinor ?? 0n;
    const liabilitiesMinor = liabilities._sum.balanceMinor ?? 0n;
    return {
      currency: user.currency,
      assetsMinor: toMinorNumber(assetsMinor),
      liabilitiesMinor: toMinorNumber(liabilitiesMinor),
      netWorthMinor: toMinorNumber(assetsMinor + liabilitiesMinor),
    };
  }

  async create(userId: string, dto: CreateAccountDto): Promise<AccountView> {
    const account = await this.prisma.$transaction(async (tx) => {
      const currency = await lockUserCurrency(tx, userId, 'share');
      if (!currency) throw new NotFoundException('User not found');
      return tx.account.create({
        data: {
          userId,
          name: dto.name,
          bank: dto.bank,
          type: dto.type,
          color: dto.color,
          balanceMinor: toMinorBigInt(dto.balanceMinor),
          currency,
          lastSyncedAt: new Date(),
        },
      });
    });
    return toAccountView(account);
  }

  async update(
    userId: string,
    id: string,
    dto: UpdateAccountDto,
  ): Promise<AccountView> {
    // updateMany keeps the ownership check inside the write itself.
    const { count } = await this.prisma.account.updateMany({
      where: { id, userId },
      data: dto,
    });
    if (count === 0) throw new NotFoundException('Account not found');
    return this.get(userId, id);
  }

  async remove(userId: string, id: string): Promise<void> {
    const { count } = await this.prisma.account.deleteMany({
      where: { id, userId },
    });
    if (count === 0) throw new NotFoundException('Account not found');
  }
}
