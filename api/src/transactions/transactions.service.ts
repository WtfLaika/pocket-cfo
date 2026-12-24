import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';

import { DomainEvent, type UserEvent } from '../common/events.js';
import { toMinorBigInt } from '../common/money/money.js';
import {
  decodeCursor,
  encodeCursor,
  type Page,
} from '../common/pagination/cursor.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { RecurringService } from '../recurring/recurring.service.js';
import { toTransactionView, type TransactionView } from './transaction.view.js';
import type {
  CreateTransactionDto,
  ListTransactionsQuery,
  UpdateTransactionDto,
} from './transactions.schemas.js';

@Injectable()
export class TransactionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly events: EventEmitter2,
    private readonly recurring: RecurringService,
  ) {}

  async list(
    userId: string,
    query: ListTransactionsQuery,
  ): Promise<Page<TransactionView>> {
    const where: Prisma.TransactionWhereInput = {
      userId,
      category: query.category,
      accountId: query.accountId,
      merchant: query.search
        ? { contains: query.search, mode: 'insensitive' }
        : undefined,
      amountMinor: query.type
        ? query.type === 'income'
          ? { gt: 0n }
          : { lt: 0n }
        : undefined,
      occurredAt:
        query.from || query.to ? { gte: query.from, lte: query.to } : undefined,
    };

    if (query.cursor) {
      const cursor = decodeCursor(query.cursor);
      const after: Prisma.TransactionWhereInput = {
        OR: [
          { occurredAt: { lt: new Date(cursor.t) } },
          { occurredAt: new Date(cursor.t), id: { lt: cursor.id } },
        ],
      };
      where.AND = [after];
    }

    const rows = await this.prisma.transaction.findMany({
      where,
      orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
      take: query.limit + 1,
    });

    const hasMore = rows.length > query.limit;
    const items = hasMore ? rows.slice(0, query.limit) : rows;
    const last = items.at(-1);
    return {
      data: items.map(toTransactionView),
      nextCursor:
        hasMore && last
          ? encodeCursor({ t: last.occurredAt.toISOString(), id: last.id })
          : null,
    };
  }

  async get(userId: string, id: string): Promise<TransactionView> {
    const transaction = await this.prisma.transaction.findFirst({
      where: { id, userId },
    });
    if (!transaction) throw new NotFoundException('Transaction not found');
    return toTransactionView(transaction);
  }

  async create(
    userId: string,
    dto: CreateTransactionDto,
  ): Promise<TransactionView> {
    this.assertSignMatchesCategory(dto.category, dto.amountMinor);

    const created = await this.prisma.$transaction(async (tx) => {
      await this.assertAccountOwned(tx, userId, dto.accountId);
      const transaction = await tx.transaction.create({
        data: {
          userId,
          accountId: dto.accountId,
          merchant: dto.merchant,
          category: dto.category,
          amountMinor: toMinorBigInt(dto.amountMinor),
          occurredAt: dto.occurredAt ?? new Date(),
          note: dto.note,
          isRecurring: dto.isRecurring || dto.recurring !== undefined,
        },
      });
      await tx.account.update({
        where: { id: dto.accountId },
        data: { balanceMinor: { increment: transaction.amountMinor } },
      });
      if (dto.recurring) {
        // Same database transaction: if scheduling fails, nothing is recorded.
        await this.recurring.createIn(tx, userId, {
          accountId: dto.accountId,
          merchant: dto.merchant,
          category: dto.category,
          amountMinor: dto.amountMinor,
          cadence: dto.recurring.cadence,
          startDate: dto.recurring.nextDate,
        });
      }
      return transaction;
    });

    const view = toTransactionView(created);
    this.publish(DomainEvent.TransactionCreated, userId, view);
    return view;
  }

  async update(
    userId: string,
    id: string,
    dto: UpdateTransactionDto,
  ): Promise<TransactionView> {
    const updated = await this.prisma.$transaction(async (tx) => {
      const current = await this.lockTransaction(tx, userId, id);

      const nextAmount =
        dto.amountMinor !== undefined
          ? toMinorBigInt(dto.amountMinor)
          : current.amountMinor;
      const nextAccountId = dto.accountId ?? current.accountId;
      this.assertSignMatchesCategory(
        dto.category ?? current.category,
        Number(nextAmount),
      );
      if (nextAccountId !== current.accountId) {
        await this.assertAccountOwned(tx, userId, nextAccountId);
      }

      // The row is locked and owned (see above); the owner stays in the write too.
      await tx.transaction.updateMany({
        where: { id, userId },
        data: {
          accountId: dto.accountId,
          merchant: dto.merchant,
          category: dto.category,
          amountMinor: dto.amountMinor !== undefined ? nextAmount : undefined,
          occurredAt: dto.occurredAt,
          note: dto.note,
          isRecurring: dto.isRecurring,
        },
      });
      const transaction = await tx.transaction.findFirstOrThrow({
        where: { id, userId },
      });

      // Keep account balances in step with the ledger.
      await this.adjustBalances(tx, [
        { accountId: current.accountId, delta: -current.amountMinor },
        { accountId: nextAccountId, delta: nextAmount },
      ]);
      return transaction;
    });

    const view = toTransactionView(updated);
    this.publish(DomainEvent.TransactionUpdated, userId, view);
    return view;
  }

  async remove(userId: string, id: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const current = await this.lockTransaction(tx, userId, id);
      await tx.transaction.deleteMany({ where: { id, userId } });
      await this.adjustBalances(tx, [
        { accountId: current.accountId, delta: -current.amountMinor },
      ]);
    });
    this.publish(DomainEvent.TransactionDeleted, userId, { id });
  }

  /**
   * Locks the transaction row until the surrounding database transaction ends.
   * Balances are adjusted by the difference from the stored amount, so two edits
   * that both read the old amount would each add their own difference and the
   * balance would drift. The second writer waits here and then reads the amount
   * the first one stored.
   */
  private async lockTransaction(
    tx: Prisma.TransactionClient,
    userId: string,
    id: string,
  ) {
    // Prisma has no query option for row locks.
    await tx.$queryRaw`
      SELECT id FROM transactions
      WHERE id = ${id}::uuid AND "userId" = ${userId}::uuid
      FOR UPDATE`;
    const current = await tx.transaction.findFirst({ where: { id, userId } });
    if (!current) throw new NotFoundException('Transaction not found');
    return current;
  }

  /**
   * Applies balance changes in a fixed account order. Two requests that move
   * money between the same accounts in opposite directions would otherwise lock
   * them in opposite orders and deadlock.
   */
  private async adjustBalances(
    tx: Prisma.TransactionClient,
    changes: { accountId: string; delta: bigint }[],
  ) {
    const byAccount = new Map<string, bigint>();
    for (const { accountId, delta } of changes) {
      byAccount.set(accountId, (byAccount.get(accountId) ?? 0n) + delta);
    }
    for (const [accountId, delta] of [...byAccount].sort(([a], [b]) =>
      a < b ? -1 : 1,
    )) {
      if (delta === 0n) continue;
      await tx.account.update({
        where: { id: accountId },
        data: { balanceMinor: { increment: delta } },
      });
    }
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

  private assertSignMatchesCategory(category: string, amountMinor: number) {
    if (category === 'INCOME' && amountMinor < 0) {
      throw new BadRequestException(
        'Income transactions must have a positive amount',
      );
    }
  }

  private publish(event: string, userId: string, payload: unknown) {
    this.events.emit(event, { userId, payload } satisfies UserEvent);
  }
}
