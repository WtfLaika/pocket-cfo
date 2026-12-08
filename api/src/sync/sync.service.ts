import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';

import type { Env } from '../config/env.js';

import type { Account, SyncEvent } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  SYNC_QUEUE,
  syncAccountJob,
  type SyncAccountJobData,
} from './sync.constants.js';

export interface SyncStatusItem {
  accountId: string;
  label: string;
  state: Account['syncStatus'];
  detail: SyncEvent['detail'] | null;
  count: number | null;
  lastSyncedAt: string | null;
  errorMessage: string | null;
}

@Injectable()
export class SyncService {
  private readonly backoffMs: number;

  constructor(
    private readonly prisma: PrismaService,
    config: ConfigService<Env, true>,
    @InjectQueue(SYNC_QUEUE) private readonly queue: Queue<SyncAccountJobData>,
  ) {
    this.backoffMs = config.get('SYNC_BACKOFF_MS', { infer: true });
  }

  /** Queues a sync for one account, or every account when `accountId` is omitted. */
  async requestSync(
    userId: string,
    accountId?: string,
  ): Promise<{ queued: number }> {
    const accounts = await this.prisma.account.findMany({
      where: { userId, ...(accountId && { id: accountId }) },
      select: { id: true },
    });
    if (accountId && accounts.length === 0)
      throw new NotFoundException('Account not found');

    await this.prisma.account.updateMany({
      where: { id: { in: accounts.map((account) => account.id) } },
      data: { syncStatus: 'PENDING', lastSyncError: null },
    });

    await this.queue.addBulk(
      accounts.map((account) =>
        syncAccountJob(userId, account.id, this.backoffMs),
      ),
    );
    return { queued: accounts.length };
  }

  async status(
    userId: string,
  ): Promise<{ overall: Account['syncStatus']; data: SyncStatusItem[] }> {
    const [accounts, events] = await Promise.all([
      this.prisma.account.findMany({
        where: { userId },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      }),
      this.prisma.syncEvent.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        distinct: ['accountId'],
      }),
    ]);
    const latest = new Map(events.map((event) => [event.accountId, event]));

    const data = accounts.map((account): SyncStatusItem => {
      const event = latest.get(account.id);
      return {
        accountId: account.id,
        label: `${account.bank} ${account.name}`,
        state: account.syncStatus,
        detail: event?.detail ?? null,
        count: event?.count ?? null,
        lastSyncedAt: account.lastSyncedAt?.toISOString() ?? null,
        errorMessage: account.lastSyncError,
      };
    });

    const overall = data.some((item) => item.state === 'FAILED')
      ? 'FAILED'
      : data.some((item) => item.state === 'PENDING')
        ? 'PENDING'
        : 'SYNCED';
    return { overall, data };
  }
}
