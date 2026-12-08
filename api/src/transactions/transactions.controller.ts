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
  createTransactionSchema,
  listTransactionsQuerySchema,
  updateTransactionSchema,
  type CreateTransactionDto,
  type ListTransactionsQuery,
  type UpdateTransactionDto,
} from './transactions.schemas.js';
import { TransactionsService } from './transactions.service.js';

@ApiTags('transactions')
@ApiBearerAuth()
@Controller('transactions')
export class TransactionsController {
  constructor(private readonly transactions: TransactionsService) {}

  @Get()
  list(
    @CurrentUser('id') userId: string,
    @Query({ schema: listTransactionsQuerySchema })
    query: ListTransactionsQuery,
  ) {
    return this.transactions.list(userId, query);
  }

  @Get(':id')
  get(
    @CurrentUser('id') userId: string,
    @Param('id', { schema: uuidParam }) id: string,
  ) {
    return this.transactions.get(userId, id);
  }

  @Post()
  create(
    @CurrentUser('id') userId: string,
    @Body({ schema: createTransactionSchema }) dto: CreateTransactionDto,
  ) {
    return this.transactions.create(userId, dto);
  }

  @Patch(':id')
  update(
    @CurrentUser('id') userId: string,
    @Param('id', { schema: uuidParam }) id: string,
    @Body({ schema: updateTransactionSchema }) dto: UpdateTransactionDto,
  ) {
    return this.transactions.update(userId, id, dto);
  }

  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete(':id')
  async remove(
    @CurrentUser('id') userId: string,
    @Param('id', { schema: uuidParam }) id: string,
  ) {
    await this.transactions.remove(userId, id);
  }
}
