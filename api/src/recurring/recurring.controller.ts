import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';

import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { uuidParam } from '../common/finance.js';
import {
  createRecurringSchema,
  updateRecurringSchema,
  type CreateRecurringDto,
  type UpdateRecurringDto,
} from './recurring.schemas.js';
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

  /** Schedules a payment that posts a transaction on every due date. */
  @Post()
  create(
    @CurrentUser('id') userId: string,
    @Body({ schema: createRecurringSchema }) dto: CreateRecurringDto,
  ) {
    return this.recurring.create(userId, dto);
  }

  /** Re-runs detection over recent transactions (scheduled payments are left alone). */
  @HttpCode(HttpStatus.OK)
  @Post('refresh')
  async refresh(@CurrentUser('id') userId: string) {
    return { data: await this.recurring.refresh(userId) };
  }

  @Patch(':id')
  update(
    @CurrentUser('id') userId: string,
    @Param('id', { schema: uuidParam }) id: string,
    @Body({ schema: updateRecurringSchema }) dto: UpdateRecurringDto,
  ) {
    return this.recurring.update(userId, id, dto);
  }

  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete(':id')
  async remove(
    @CurrentUser('id') userId: string,
    @Param('id', { schema: uuidParam }) id: string,
  ) {
    await this.recurring.remove(userId, id);
  }

  /** Skips the next occurrence without posting a transaction. */
  @HttpCode(HttpStatus.OK)
  @Post(':id/skip')
  skip(
    @CurrentUser('id') userId: string,
    @Param('id', { schema: uuidParam }) id: string,
  ) {
    return this.recurring.skip(userId, id);
  }
}
