import { Injectable } from '@nestjs/common';

import { DAY_MS } from '../common/dates.js';
import { toMinorNumber } from '../common/money/money.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  bucketSpending,
  percentChange,
  type TrendPoint,
} from './insights.math.js';

const TREND_BUCKETS = 12;
const TOP_CATEGORIES = 5;

export interface InsightsSummary {
  currency: string;
  period: { from: string; to: string };
  incomeMinor: number;
  outflowMinor: number;
  netMinor: number;
  /** Whole-percent change versus the preceding window of equal length; null without a baseline. */
  incomeChangePercent: number | null;
  outflowChangePercent: number | null;
  trend: TrendPoint[];
  topCategories: {
    category: string;
    spentMinor: number;
    sharePercent: number;
  }[];
}

@Injectable()
export class InsightsService {
  constructor(private readonly prisma: PrismaService) {}

  async summary(
    userId: string,
    days: number,
    now = new Date(),
  ): Promise<InsightsSummary> {
    const to = now;
    const from = new Date(to.getTime() - days * DAY_MS);
    const previousFrom = new Date(from.getTime() - days * DAY_MS);

    const inRange = (start: Date, end: Date) => ({
      userId,
      occurredAt: { gte: start, lt: end },
    });
    const sum = async (start: Date, end: Date, sign: 'income' | 'outflow') => {
      const { _sum } = await this.prisma.transaction.aggregate({
        where: {
          ...inRange(start, end),
          amountMinor: sign === 'income' ? { gt: 0n } : { lt: 0n },
        },
        _sum: { amountMinor: true },
      });
      const total = _sum.amountMinor ?? 0n;
      return sign === 'income' ? total : -total;
    };

    const [
      user,
      income,
      outflow,
      previousIncome,
      previousOutflow,
      categories,
      spendRows,
    ] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({
        where: { id: userId },
        select: { currency: true },
      }),
      sum(from, to, 'income'),
      sum(from, to, 'outflow'),
      sum(previousFrom, from, 'income'),
      sum(previousFrom, from, 'outflow'),
      this.prisma.transaction.groupBy({
        by: ['category'],
        where: { ...inRange(from, to), amountMinor: { lt: 0n } },
        _sum: { amountMinor: true },
        orderBy: { _sum: { amountMinor: 'asc' } },
        take: TOP_CATEGORIES,
      }),
      this.prisma.transaction.findMany({
        where: { ...inRange(from, to), amountMinor: { lt: 0n } },
        select: { occurredAt: true, amountMinor: true },
      }),
    ]);

    return {
      currency: user.currency,
      period: { from: from.toISOString(), to: to.toISOString() },
      incomeMinor: toMinorNumber(income),
      outflowMinor: toMinorNumber(outflow),
      netMinor: toMinorNumber(income - outflow),
      incomeChangePercent: percentChange(income, previousIncome),
      outflowChangePercent: percentChange(outflow, previousOutflow),
      trend: bucketSpending(
        spendRows.map((row) => ({
          occurredAt: row.occurredAt,
          spendMinor: -row.amountMinor,
        })),
        from,
        to,
        TREND_BUCKETS,
      ),
      topCategories: categories.map((row) => {
        const spent = -(row._sum.amountMinor ?? 0n);
        return {
          category: row.category,
          spentMinor: toMinorNumber(spent),
          sharePercent: outflow === 0n ? 0 : Number((spent * 100n) / outflow),
        };
      }),
    };
  }
}
