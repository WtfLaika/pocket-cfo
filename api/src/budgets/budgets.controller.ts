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
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';

import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { uuidParam } from '../common/finance.js';
import {
  budgetsQuerySchema,
  createBudgetSchema,
  updateBudgetSchema,
  type BudgetsQuery,
  type CreateBudgetDto,
  type UpdateBudgetDto,
} from './budgets.schemas.js';
import { BudgetsService } from './budgets.service.js';

@ApiTags('budgets')
@ApiBearerAuth()
@Controller('budgets')
export class BudgetsController {
  constructor(private readonly budgets: BudgetsService) {}

  @Get()
  list(
    @CurrentUser('id') userId: string,
    @Query({ schema: budgetsQuerySchema }) query: BudgetsQuery,
  ) {
    return this.budgets.list(userId, query.month);
  }

  @Post()
  create(
    @CurrentUser('id') userId: string,
    @Body({ schema: createBudgetSchema }) dto: CreateBudgetDto,
  ) {
    return this.budgets.create(userId, dto);
  }

  @Patch(':id')
  update(
    @CurrentUser('id') userId: string,
    @Param('id', { schema: uuidParam }) id: string,
    @Body({ schema: updateBudgetSchema }) dto: UpdateBudgetDto,
  ) {
    return this.budgets.update(userId, id, dto);
  }

  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete(':id')
  async remove(
    @CurrentUser('id') userId: string,
    @Param('id', { schema: uuidParam }) id: string,
  ) {
    await this.budgets.remove(userId, id);
  }
}
