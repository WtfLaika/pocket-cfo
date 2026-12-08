import { Injectable } from '@nestjs/common';

import { DAY_MS } from '../common/dates.js';
import { toMinorNumber } from '../common/money/money.js';
import type { RecurringPayment } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { detectRecurring } from './recurring-detector.js';

export interface RecurringView {
  id: string;
  merchant: string;
  category: RecurringPayment['category'];
  cadence: RecurringPayment['cadence'];
  /** Absolute charge size; the sign lives in `direction`. */
  amountMinor: number;
  direction: 'inflow' | 'outflow';
  nextDate: string;
  /** Change in absolute amount versus the previous charge (positive = more expensive). */
  priceChangeMinor: number | null;
}

const LOOKBACK_DAYS = 120;

export function toRecurringView(payment: RecurringPayment): RecurringView {
  const magnitude = (value: bigint) => (value < 0n ? -value : value);
  return {
    id: payment.id,
    merchant: payment.merchant,
    category: payment.category,
    cadence: payment.cadence,
    amountMinor: toMinorNumber(magnitude(payment.amountMinor)),
    direction: payment.amountMinor < 0n ? 'outflow' : 'inflow',
    nextDate: payment.nextDate.toISOString(),
    priceChangeMinor:
      payment.previousAmountMinor === null
        ? null
        : toMinorNumber(
            magnitude(payment.amountMinor) -
              magnitude(payment.previousAmountMinor),
          ),
  };
}

@Injectable()
export class RecurringService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string): Promise<RecurringView[]> {
    const payments = await this.prisma.recurringPayment.findMany({
      where: { userId },
      orderBy: [{ nextDate: 'asc' }, { id: 'asc' }],
    });
    return payments.map(toRecurringView);
  }

  /** Re-derives recurring payments from recent transactions and replaces the stored set. */
  async refresh(userId: string): Promise<RecurringView[]> {
    const since = new Date(Date.now() - LOOKBACK_DAYS * DAY_MS);
    const transactions = await this.prisma.transaction.findMany({
      where: { userId, occurredAt: { gte: since } },
      select: {
        merchant: true,
        category: true,
        amountMinor: true,
        occurredAt: true,
        isRecurring: true,
      },
    });
    const detected = detectRecurring(transactions);

    await this.prisma.$transaction([
      this.prisma.recurringPayment.deleteMany({
        where: {
          userId,
          merchant: { notIn: detected.map((item) => item.merchant) },
        },
      }),
      ...detected.map((item) =>
        this.prisma.recurringPayment.upsert({
          where: { userId_merchant: { userId, merchant: item.merchant } },
          create: { userId, ...item },
          update: item,
        }),
      ),
    ]);
    return this.list(userId);
  }
}
