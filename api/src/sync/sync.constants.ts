import type { JobsOptions } from 'bullmq';

export const SYNC_QUEUE = 'sync';

export const SyncJob = {
  Account: 'sync-account',
  All: 'sync-all',
} as const;

export interface SyncAccountJobData {
  userId: string;
  accountId: string;
}

export const SYNC_ATTEMPTS = 3;

export function syncAccountJob(
  userId: string,
  accountId: string,
  backoffMs: number,
) {
  return {
    name: SyncJob.Account,
    data: { userId, accountId } satisfies SyncAccountJobData,
    opts: {
      // One job per account at a time: duplicate taps collapse into the pending job.
      jobId: `sync_${accountId}`,
      attempts: SYNC_ATTEMPTS,
      backoff: { type: 'exponential', delay: backoffMs },
      removeOnComplete: true,
      removeOnFail: 100,
    } satisfies JobsOptions,
  };
}
