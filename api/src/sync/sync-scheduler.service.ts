import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';

import type { Env } from '../config/env.js';
import { SYNC_QUEUE, SyncJob } from './sync.constants.js';

/**
 * Registers one repeatable "sync everything" job. BullMQ stores the schedule
 * in Redis, so with several API instances it still fires exactly once per tick.
 */
@Injectable()
export class SyncSchedulerService implements OnApplicationBootstrap {
  private readonly logger = new Logger(SyncSchedulerService.name);
  private readonly pattern: string;

  constructor(
    config: ConfigService<Env, true>,
    @InjectQueue(SYNC_QUEUE) private readonly queue: Queue,
  ) {
    this.pattern = config.get('SYNC_CRON', { infer: true }).trim();
  }

  async onApplicationBootstrap() {
    if (!this.pattern) {
      await this.queue.removeJobScheduler(SyncJob.All);
      this.logger.log('Scheduled sync disabled (SYNC_CRON is empty)');
      return;
    }
    await this.queue.upsertJobScheduler(
      SyncJob.All,
      { pattern: this.pattern },
      { name: SyncJob.All, opts: { removeOnComplete: true, removeOnFail: 20 } },
    );
    this.logger.log(`Scheduled sync registered (${this.pattern})`);
  }
}
