import { Processor, WorkerHost } from '@nestjs/bullmq';

import { RECURRING_QUEUE } from './recurring.constants.js';
import { RecurringRunnerService } from './recurring-runner.service.js';

@Processor(RECURRING_QUEUE, { concurrency: 1 })
export class RecurringProcessor extends WorkerHost {
  constructor(private readonly runner: RecurringRunnerService) {
    super();
  }

  async process(): Promise<void> {
    await this.runner.runDue();
  }
}
