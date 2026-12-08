import { Module } from '@nestjs/common';
import { TerminusModule } from '@nestjs/terminus';

import { SyncModule } from '../sync/sync.module.js';
import { HealthController } from './health.controller.js';
import { DependencyHealthIndicators } from './health.indicators.js';

@Module({
  imports: [TerminusModule, SyncModule],
  controllers: [HealthController],
  providers: [DependencyHealthIndicators],
})
export class HealthModule {}
