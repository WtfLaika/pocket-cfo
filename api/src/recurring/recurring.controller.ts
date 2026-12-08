import { Controller, Get, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';

import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { RecurringService } from './recurring.service.js';

@ApiTags('recurring')
@ApiBearerAuth()
@Controller('recurring')
export class RecurringController {
  constructor(private readonly recurring: RecurringService) {}

  @Get()
  async list(@CurrentUser('id') userId: string) {
    return { data: await this.recurring.list(userId) };
  }

  /** Re-runs detection over recent transactions. */
  @HttpCode(HttpStatus.OK)
  @Post('refresh')
  async refresh(@CurrentUser('id') userId: string) {
    return { data: await this.recurring.refresh(userId) };
  }
}
