import { Injectable, NotFoundException } from '@nestjs/common';

import { monthRangeUtc } from '../common/dates.js';
import { toMinorBigInt, toMinorNumber } from '../common/money/money.js';
import type { Budget } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateBudgetDto, UpdateBudgetDto } from './budgets.schemas.js';

export interface BudgetView {
  id: string;
  category: Budget['category'];
  limitMinor: number;
  spentMinor: number;
  remainingMinor: number;
  /** Whole percent of the limit already spent; can exceed 100. */
  percentUsed: number;
  status: 'ok' | 'warning' | 'over';
}

const WARNING_THRESHOLD_PERCENT = 80;

export function toBudgetView(budget: Budget, spentMinor: bigint): BudgetView {
  const percentUsed = Number((spentMinor * 100n) / budget.limitMinor);
  return {
    id: budget.id,
    category: budget.category,
    limitMinor: toMinorNumber(budget.limitMinor),
    spentMinor: toMinorNumber(spentMinor),
    remainingMinor: toMinorNumber(budget.limitMinor - spentMinor),
    percentUsed,
    status:
      percentUsed >= 100
        ? 'over'
        : percentUsed >= WARNING_THRESHOLD_PERCENT
          ? 'warning'
          : 'ok',
  };
}

@Injectable()
export class BudgetsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(
    userId: string,
    month?: string,
  ): Promise<{ month: string; data: BudgetView[] }> {
    const range = monthRangeUtc(month);
    const [budgets, spending] = await Promise.all([
      this.prisma.budget.findMany({
        where: { userId },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      }),
      this.prisma.transaction.groupBy({
        by: ['category'],
        where: {
          userId,
          amountMinor: { lt: 0n },
          occurredAt: { gte: range.start, lt: range.end },
        },
        _sum: { amountMinor: true },
      }),
    ]);

    const spentByCategory = new Map(
      spending.map((row) => [row.category, -(row._sum.amountMinor ?? 0n)]),
    );
    return {
      month: range.month,
      data: budgets.map((budget) =>
        toBudgetView(budget, spentByCategory.get(budget.category) ?? 0n),
      ),
    };
  }

  async create(userId: string, dto: CreateBudgetDto): Promise<BudgetView> {
    const budget = await this.prisma.budget.create({
      data: {
        userId,
        category: dto.category,
        limitMinor: toMinorBigInt(dto.limitMinor),
      },
    });
    return this.withSpent(userId, budget);
  }

  async update(
    userId: string,
    id: string,
    dto: UpdateBudgetDto,
  ): Promise<BudgetView> {
    const { count } = await this.prisma.budget.updateMany({
      where: { id, userId },
      data: { limitMinor: toMinorBigInt(dto.limitMinor) },
    });
    if (count === 0) throw new NotFoundException('Budget not found');
    const budget = await this.prisma.budget.findFirstOrThrow({
      where: { id, userId },
    });
    return this.withSpent(userId, budget);
  }

  async remove(userId: string, id: string): Promise<void> {
    const { count } = await this.prisma.budget.deleteMany({
      where: { id, userId },
    });
    if (count === 0) throw new NotFoundException('Budget not found');
  }

  private async withSpent(userId: string, budget: Budget): Promise<BudgetView> {
    const range = monthRangeUtc();
    const { _sum } = await this.prisma.transaction.aggregate({
      where: {
        userId,
        category: budget.category,
        amountMinor: { lt: 0n },
        occurredAt: { gte: range.start, lt: range.end },
      },
      _sum: { amountMinor: true },
    });
    return toBudgetView(budget, -(_sum.amountMinor ?? 0n));
  }
}
