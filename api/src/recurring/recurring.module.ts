import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';

import { RECURRING_QUEUE } from './recurring.constants.js';
import { RecurringController } from './recurring.controller.js';
import { RecurringProcessor } from './recurring.processor.js';
import { RecurringService } from './recurring.service.js';
import { RecurringRunnerService } from './recurring-runner.service.js';
import { RecurringSchedulerService } from './recurring-scheduler.service.js';

@Module({
  imports: [BullModule.registerQueue({ name: RECURRING_QUEUE })],
  controllers: [RecurringController],
  providers: [
    RecurringService,
    RecurringRunnerService,
    RecurringSchedulerService,
    RecurringProcessor,
  ],
  exports: [RecurringService],
})
export class RecurringModule {}
