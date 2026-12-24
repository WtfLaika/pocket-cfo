import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { DAY_MS } from '../common/dates.js';
import { toMinorBigInt, toMinorNumber } from '../common/money/money.js';
import type { Prisma, RecurringPayment } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { nextOccurrenceAfter, startOfUtcDay } from './recurrence.js';
import { detectedKeyOf, detectRecurring } from './recurring-detector.js';
import type {
  CreateRecurringDto,
  UpdateRecurringDto,
} from './recurring.schemas.js';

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
  /** `DETECTED` rows are read-only; only `SCHEDULED` ones can be changed and are posted automatically. */
  source: RecurringPayment['source'];
  /** The account a scheduled payment is charged to. */
  accountId: string | null;
  lastPostedAt: string | null;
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
    source: payment.source,
    accountId: payment.accountId,
    lastPostedAt: payment.lastPostedAt?.toISOString() ?? null,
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

  async create(
    userId: string,
    dto: CreateRecurringDto,
  ): Promise<RecurringView> {
    const payment = await this.prisma.$transaction((tx) =>
      this.createIn(tx, userId, dto),
    );
    return toRecurringView(payment);
  }

  /**
   * Schedules a payment inside the caller's database transaction, so it can be
   * created together with something else (a transaction) or not at all.
   */
  async createIn(
    tx: Prisma.TransactionClient,
    userId: string,
    dto: CreateRecurringDto,
  ): Promise<RecurringPayment> {
    this.assertSignMatchesCategory(dto.category, dto.amountMinor);
    this.assertNotInPast(dto.startDate);
    await this.assertAccountOwned(tx, userId, dto.accountId);
    const created = await tx.recurringPayment.create({
      data: {
        userId,
        source: 'SCHEDULED',
        accountId: dto.accountId,
        merchant: dto.merchant,
        category: dto.category,
        amountMinor: toMinorBigInt(dto.amountMinor),
        cadence: dto.cadence,
        anchorDate: dto.startDate,
        nextDate: dto.startDate,
      },
    });
    // The detected twin (same merchant) would show the payment twice.
    await tx.recurringPayment.deleteMany({
      where: {
        userId,
        source: 'DETECTED',
        merchant: { equals: dto.merchant, mode: 'insensitive' },
      },
    });
    return created;
  }

  async update(
    userId: string,
    id: string,
    dto: UpdateRecurringDto,
  ): Promise<RecurringView> {
    const current = await this.findScheduled(userId, id);

    const category = dto.category ?? current.category;
    const amountMinor =
      dto.amountMinor !== undefined
        ? dto.amountMinor
        : Number(current.amountMinor);
    this.assertSignMatchesCategory(category, amountMinor);
    if (dto.nextDate) this.assertNotInPast(dto.nextDate);

    const reschedule = dto.cadence !== undefined || dto.nextDate !== undefined;
    const nextDate = dto.nextDate ?? current.nextDate;

    const payment = await this.prisma.$transaction(async (tx) => {
      if (dto.accountId && dto.accountId !== current.accountId) {
        await this.assertAccountOwned(tx, userId, dto.accountId);
      }
      // The row stays owned by `userId` in the write itself, not only in the lookup above.
      const { count } = await tx.recurringPayment.updateMany({
        where: { id, userId, source: 'SCHEDULED' },
        data: {
          accountId: dto.accountId,
          merchant: dto.merchant,
          category: dto.category,
          amountMinor:
            dto.amountMinor !== undefined
              ? toMinorBigInt(dto.amountMinor)
              : undefined,
          cadence: dto.cadence,
          ...(reschedule && { nextDate, anchorDate: nextDate }),
        },
      });
      if (count === 0)
        throw new NotFoundException('Recurring payment not found');
      return tx.recurringPayment.findFirstOrThrow({ where: { id, userId } });
    });
    return toRecurringView(payment);
  }

  async remove(userId: string, id: string): Promise<void> {
    await this.findScheduled(userId, id);
    // Transactions already posted stay; their link to this payment is cleared.
    await this.prisma.recurringPayment.deleteMany({
      where: { id, userId, source: 'SCHEDULED' },
    });
  }

  /** Moves to the following occurrence without posting anything. */
  async skip(userId: string, id: string): Promise<RecurringView> {
    const current = await this.findScheduled(userId, id);
    const nextDate = nextOccurrenceAfter(
      current.anchorDate ?? current.nextDate,
      current.cadence,
      current.nextDate,
    );
    // Only advance if nobody else (the runner, another tap) moved it meanwhile.
    const { count } = await this.prisma.recurringPayment.updateMany({
      where: {
        id,
        userId,
        source: 'SCHEDULED',
        nextDate: current.nextDate,
      },
      data: { nextDate },
    });
    if (count === 0) {
      throw new NotFoundException('Recurring payment not found');
    }
    return toRecurringView(
      await this.prisma.recurringPayment.findFirstOrThrow({
        where: { id, userId },
      }),
    );
  }

  /**
   * Re-derives detected payments from recent transactions and replaces the
   * stored detected set. Scheduled payments are never touched, and a merchant
   * that already has one is not detected again.
   */
  async refresh(userId: string): Promise<RecurringView[]> {
    const since = new Date(Date.now() - LOOKBACK_DAYS * DAY_MS);
    const [transactions, scheduled] = await Promise.all([
      this.prisma.transaction.findMany({
        where: { userId, occurredAt: { gte: since } },
        select: {
          merchant: true,
          category: true,
          amountMinor: true,
          occurredAt: true,
          isRecurring: true,
        },
      }),
      this.prisma.recurringPayment.findMany({
        where: { userId, source: 'SCHEDULED' },
        select: { merchant: true },
      }),
    ]);
    const covered = new Set(
      scheduled.map((item) => detectedKeyOf(item.merchant)),
    );
    const detected = detectRecurring(transactions).filter(
      (item) => !covered.has(detectedKeyOf(item.merchant)),
    );

    const keyed = detected.map((item) => ({
      ...item,
      detectedKey: detectedKeyOf(item.merchant),
    }));

    await this.prisma.$transaction([
      this.prisma.recurringPayment.deleteMany({
        where: {
          userId,
          source: 'DETECTED',
          OR: [
            { detectedKey: null },
            { detectedKey: { notIn: keyed.map((item) => item.detectedKey) } },
          ],
        },
      }),
      ...keyed.map((item) =>
        this.prisma.recurringPayment.upsert({
          where: {
            userId_detectedKey: { userId, detectedKey: item.detectedKey },
          },
          create: { userId, source: 'DETECTED', ...item },
          update: item,
        }),
      ),
    ]);
    return this.list(userId);
  }

  private async findScheduled(userId: string, id: string) {
    const payment = await this.prisma.recurringPayment.findFirst({
      where: { id, userId },
    });
    if (!payment) throw new NotFoundException('Recurring payment not found');
    if (payment.source !== 'SCHEDULED') {
      throw new BadRequestException(
        'Detected payments are managed automatically and cannot be changed',
      );
    }
    return payment;
  }

  private async assertAccountOwned(
    tx: Prisma.TransactionClient,
    userId: string,
    accountId: string,
  ) {
    const account = await tx.account.findFirst({
      where: { id: accountId, userId },
      select: { id: true },
    });
    if (!account) throw new NotFoundException('Account not found');
  }

  /** Income is money in; everything else is money out. */
  private assertSignMatchesCategory(category: string, amountMinor: number) {
    if (category === 'INCOME' ? amountMinor < 0 : amountMinor > 0) {
      throw new BadRequestException(
        category === 'INCOME'
          ? 'Income must have a positive amount'
          : 'Payments must have a negative amount',
      );
    }
  }

  /**
   * Dates are the calendar day on the user's phone, which can be a day behind
   * UTC (the evening in the Americas), so yesterday in UTC is still "today" for them.
   */
  private assertNotInPast(date: Date) {
    const earliest = new Date(startOfUtcDay(new Date()).getTime() - DAY_MS);
    if (date < earliest) {
      throw new BadRequestException('The date cannot be in the past');
    }
  }
}
