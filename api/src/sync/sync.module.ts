import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';

import { RecurringModule } from '../recurring/recurring.module.js';
import { SimulatedBank } from './simulated-bank.js';
import { SYNC_QUEUE } from './sync.constants.js';
import { SyncController } from './sync.controller.js';
import { SyncProcessor } from './sync.processor.js';
import { SyncSchedulerService } from './sync-scheduler.service.js';
import { SyncService } from './sync.service.js';

@Module({
  imports: [BullModule.registerQueue({ name: SYNC_QUEUE }), RecurringModule],
  controllers: [SyncController],
  providers: [SyncService, SyncProcessor, SyncSchedulerService, SimulatedBank],
  exports: [BullModule],
})
export class SyncModule {}
