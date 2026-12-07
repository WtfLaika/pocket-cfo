import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import { HealthIndicatorService } from '@nestjs/terminus';
import { Queue } from 'bullmq';

import { PrismaService } from '../prisma/prisma.service.js';
import { SYNC_QUEUE } from '../sync/sync.constants.js';

@Injectable()
export class DependencyHealthIndicators {
  constructor(
    private readonly indicators: HealthIndicatorService,
    private readonly prisma: PrismaService,
    @InjectQueue(SYNC_QUEUE) private readonly queue: Queue,
  ) {}

  database(key: string) {
    return this.indicators
      .check(key)
      .attempt(() => this.prisma.$queryRaw`SELECT 1`)
      .withTimeout('2s');
  }

  redis(key: string) {
    return this.indicators
      .check(key)
      .attempt(() => this.queue.getJobCounts('waiting'))
      .withTimeout('2s');
  }
}
