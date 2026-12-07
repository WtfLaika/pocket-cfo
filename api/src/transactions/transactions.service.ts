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
          isRecurring: dto.isRecurring,
        },
      });
      await tx.account.update({
        where: { id: dto.accountId },
        data: { balanceMinor: { increment: transaction.amountMinor } },
      });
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
      const current = await tx.transaction.findFirst({ where: { id, userId } });
      if (!current) throw new NotFoundException('Transaction not found');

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

      const transaction = await tx.transaction.update({
        where: { id },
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

      // Keep account balances in step with the ledger.
      if (nextAccountId === current.accountId) {
        const delta = nextAmount - current.amountMinor;
        if (delta !== 0n) {
          await tx.account.update({
            where: { id: nextAccountId },
            data: { balanceMinor: { increment: delta } },
          });
        }
      } else {
        await tx.account.update({
          where: { id: current.accountId },
          data: { balanceMinor: { decrement: current.amountMinor } },
        });
        await tx.account.update({
          where: { id: nextAccountId },
          data: { balanceMinor: { increment: nextAmount } },
        });
      }
      return transaction;
    });

    const view = toTransactionView(updated);
    this.publish(DomainEvent.TransactionUpdated, userId, view);
    return view;
  }

  async remove(userId: string, id: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const current = await tx.transaction.findFirst({ where: { id, userId } });
      if (!current) throw new NotFoundException('Transaction not found');
      await tx.transaction.delete({ where: { id } });
      await tx.account.update({
        where: { id: current.accountId },
        data: { balanceMinor: { decrement: current.amountMinor } },
      });
    });
    this.publish(DomainEvent.TransactionDeleted, userId, { id });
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
