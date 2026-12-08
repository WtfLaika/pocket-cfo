import {
  InjectQueue,
  OnWorkerEvent,
  Processor,
  WorkerHost,
} from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Job, Queue } from 'bullmq';

import type { Env } from '../config/env.js';
import { DomainEvent, type UserEvent } from '../common/events.js';
import { toAccountView } from '../accounts/account.view.js';
import { toMinorBigInt } from '../common/money/money.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { RecurringService } from '../recurring/recurring.service.js';
import { toTransactionView } from '../transactions/transaction.view.js';
import { SimulatedBank } from './simulated-bank.js';
import {
  SYNC_QUEUE,
  SyncJob,
  syncAccountJob,
  type SyncAccountJobData,
} from './sync.constants.js';

@Processor(SYNC_QUEUE, { concurrency: 5 })
export class SyncProcessor extends WorkerHost {
  private readonly logger = new Logger(SyncProcessor.name);
  private readonly backoffMs: number;

  constructor(
    config: ConfigService<Env, true>,
    private readonly prisma: PrismaService,
    private readonly bank: SimulatedBank,
    private readonly recurring: RecurringService,
    private readonly events: EventEmitter2,
    @InjectQueue(SYNC_QUEUE) private readonly queue: Queue<SyncAccountJobData>,
  ) {
    super();
    this.backoffMs = config.get('SYNC_BACKOFF_MS', { infer: true });
  }

  async process(job: Job<SyncAccountJobData>): Promise<void> {
    if (job.name === SyncJob.All) {
      await this.enqueueEveryAccount();
      return;
    }
    await this.syncAccount(job.data);
  }

  /** Fan-out used by the scheduler: one job per account across all users. */
  private async enqueueEveryAccount() {
    const accounts = await this.prisma.account.findMany({
      select: { id: true, userId: true },
    });
    await this.queue.addBulk(
      accounts.map((account) =>
        syncAccountJob(account.userId, account.id, this.backoffMs),
      ),
    );
  }

  private async syncAccount({ userId, accountId }: SyncAccountJobData) {
    const account = await this.prisma.account.findFirst({
      where: { id: accountId, userId },
    });
    if (!account) return; // deleted while queued

    // Throws BankConnectionError on a failed attempt; BullMQ retries with backoff.
    const activity = this.bank.fetchActivity(account.bank);

    const { transactions, updated } = await this.prisma.$transaction(
      async (tx) => {
        const created = [];
        let delta = 0n;
        for (const item of activity) {
          const amountMinor = toMinorBigInt(item.amountMinor);
          created.push(
            await tx.transaction.create({
              data: {
                userId,
                accountId,
                merchant: item.merchant,
                category: item.category,
                amountMinor,
                occurredAt: item.occurredAt,
                source: 'SYNC',
              },
            }),
          );
          delta += amountMinor;
        }
        const updatedAccount = await tx.account.update({
          where: { id: accountId },
          data: {
            balanceMinor: { increment: delta },
            syncStatus: 'SYNCED',
            lastSyncedAt: new Date(),
            lastSyncError: null,
          },
        });
        await tx.syncEvent.create({
          data: {
            userId,
            accountId,
            state: 'SYNCED',
            detail: created.length > 0 ? 'NEW_TRANSACTIONS' : 'BALANCE_UPDATED',
            count: created.length > 0 ? created.length : null,
          },
        });
        return { transactions: created, updated: updatedAccount };
      },
    );

    if (transactions.length > 0) await this.recurring.refresh(userId);

    for (const transaction of transactions) {
      this.publish(
        DomainEvent.TransactionCreated,
        userId,
        toTransactionView(transaction),
      );
    }
    this.publish(DomainEvent.AccountSynced, userId, {
      account: toAccountView(updated),
      newTransactions: transactions.length,
    });
  }

  @OnWorkerEvent('failed')
  async onFailed(job: Job<SyncAccountJobData> | undefined, error: Error) {
    if (!job || job.name !== SyncJob.Account) return;
    const finalAttempt = job.attemptsMade >= (job.opts.attempts ?? 1);
    this.logger.warn(
      `Sync ${job.id} failed (attempt ${job.attemptsMade}): ${error.message}`,
    );
    if (!finalAttempt) return;

    const { userId, accountId } = job.data;
    const account = await this.prisma.account
      .update({
        where: { id: accountId },
        data: { syncStatus: 'FAILED', lastSyncError: error.message },
      })
      .catch(() => null); // account may have been deleted meanwhile
    if (!account) return;

    await this.prisma.syncEvent.create({
      data: {
        userId,
        accountId,
        state: 'FAILED',
        detail: 'CONNECTION_ERROR',
        errorMessage: error.message,
      },
    });
    this.publish(DomainEvent.SyncFailed, userId, {
      accountId,
      message: error.message,
    });
  }

  private publish(event: string, userId: string, payload: unknown) {
    this.events.emit(event, { userId, payload } satisfies UserEvent);
  }
}
