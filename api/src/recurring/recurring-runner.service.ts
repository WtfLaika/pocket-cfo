import { Injectable, Logger } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';

import { DomainEvent, type UserEvent } from '../common/events.js';
import type { Transaction } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { toTransactionView } from '../transactions/transaction.view.js';
import { nextOccurrenceAfter } from './recurrence.js';
import { MAX_CATCH_UP } from './recurring.constants.js';

/**
 * Turns due scheduled payments into real transactions. It is safe to run any
 * number of times and from several instances at once: each payment is locked
 * while it is processed, and the (payment, due date) pair is unique, so a due
 * date is posted exactly once.
 */
@Injectable()
export class RecurringRunnerService {
  private readonly logger = new Logger(RecurringRunnerService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly events: EventEmitter2,
  ) {}

  /** Posts every occurrence due at `now`. Returns how many transactions were created. */
  async runDue(now = new Date()): Promise<number> {
    const due = await this.prisma.recurringPayment.findMany({
      where: { source: 'SCHEDULED', nextDate: { lte: now } },
      select: { id: true, userId: true },
      orderBy: [{ nextDate: 'asc' }, { id: 'asc' }],
    });

    let posted = 0;
    for (const { id, userId } of due) {
      try {
        const transactions = await this.postDue(id, now);
        posted += transactions.length;
        for (const transaction of transactions) {
          this.events.emit(DomainEvent.TransactionCreated, {
            userId,
            payload: toTransactionView(transaction),
          } satisfies UserEvent);
        }
      } catch (error) {
        // One broken payment must not hold back the others; the next run retries it.
        this.logger.error(
          `Posting recurring payment ${id} failed`,
          error instanceof Error ? error.stack : String(error),
        );
      }
    }
    return posted;
  }

  private postDue(id: string, now: Date): Promise<Transaction[]> {
    return this.prisma.$transaction(async (tx) => {
      // Prisma has no query option for row locks.
      await tx.$queryRaw`
        SELECT id FROM recurring_payments
        WHERE id = ${id}::uuid FOR UPDATE`;
      const payment = await tx.recurringPayment.findUnique({ where: { id } });
      if (
        !payment ||
        payment.source !== 'SCHEDULED' ||
        !payment.accountId ||
        payment.nextDate > now
      ) {
        return []; // changed or already handled while we waited for the lock
      }

      const anchor = payment.anchorDate ?? payment.nextDate;
      const posted: Transaction[] = [];
      let dueDate = payment.nextDate;
      let delta = 0n;
      while (dueDate <= now && posted.length < MAX_CATCH_UP) {
        const existing = await tx.transaction.findFirst({
          where: { recurringPaymentId: id, recurringDueDate: dueDate },
          select: { id: true },
        });
        if (!existing) {
          posted.push(
            await tx.transaction.create({
              data: {
                userId: payment.userId,
                accountId: payment.accountId,
                merchant: payment.merchant,
                category: payment.category,
                amountMinor: payment.amountMinor,
                occurredAt: dueDate,
                source: 'RECURRING',
                isRecurring: true,
                recurringPaymentId: id,
                recurringDueDate: dueDate,
              },
            }),
          );
          delta += payment.amountMinor;
        }
        dueDate = nextOccurrenceAfter(anchor, payment.cadence, dueDate);
      }

      if (delta !== 0n) {
        await tx.account.update({
          where: { id: payment.accountId },
          data: { balanceMinor: { increment: delta } },
        });
      }
      await tx.recurringPayment.update({
        where: { id },
        data: {
          nextDate: dueDate,
          ...(posted.length > 0 && { lastPostedAt: now }),
        },
      });
      return posted;
    });
  }
}
