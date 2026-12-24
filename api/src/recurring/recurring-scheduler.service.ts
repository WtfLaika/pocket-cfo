import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';

import type { Env } from '../config/env.js';
import { RECURRING_QUEUE, RecurringJob } from './recurring.constants.js';

/**
 * Registers the repeatable "post due payments" job. BullMQ stores the schedule
 * in Redis, so with several API instances it still fires once per tick.
 */
@Injectable()
export class RecurringSchedulerService implements OnApplicationBootstrap {
  private readonly logger = new Logger(RecurringSchedulerService.name);
  private readonly pattern: string;

  constructor(
    config: ConfigService<Env, true>,
    @InjectQueue(RECURRING_QUEUE) private readonly queue: Queue,
  ) {
    this.pattern = config.get('RECURRING_CRON', { infer: true }).trim();
  }

  async onApplicationBootstrap() {
    if (!this.pattern) {
      await this.queue.removeJobScheduler(RecurringJob.RunDue);
      this.logger.log('Recurring payments disabled (RECURRING_CRON is empty)');
      return;
    }
    await this.queue.upsertJobScheduler(
      RecurringJob.RunDue,
      { pattern: this.pattern },
      {
        name: RecurringJob.RunDue,
        opts: { removeOnComplete: true, removeOnFail: 20 },
      },
    );
    this.logger.log(`Recurring payments registered (${this.pattern})`);
  }
}
