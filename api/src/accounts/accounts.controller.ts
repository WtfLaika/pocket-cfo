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
  createAccountSchema,
  updateAccountSchema,
  type CreateAccountDto,
  type UpdateAccountDto,
} from './accounts.schemas.js';
import { AccountsService } from './accounts.service.js';

@ApiTags('accounts')
@ApiBearerAuth()
@Controller('accounts')
export class AccountsController {
  constructor(private readonly accounts: AccountsService) {}

  @Get()
  async list(@CurrentUser('id') userId: string) {
    return { data: await this.accounts.list(userId) };
  }

  @Get('summary')
  summary(@CurrentUser('id') userId: string) {
    return this.accounts.summary(userId);
  }

  @Get(':id')
  get(
    @CurrentUser('id') userId: string,
    @Param('id', { schema: uuidParam }) id: string,
  ) {
    return this.accounts.get(userId, id);
  }

  @Post()
  create(
    @CurrentUser('id') userId: string,
    @Body({ schema: createAccountSchema }) dto: CreateAccountDto,
  ) {
    return this.accounts.create(userId, dto);
  }

  @Patch(':id')
  update(
    @CurrentUser('id') userId: string,
    @Param('id', { schema: uuidParam }) id: string,
    @Body({ schema: updateAccountSchema }) dto: UpdateAccountDto,
  ) {
    return this.accounts.update(userId, id, dto);
  }

  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete(':id')
  async remove(
    @CurrentUser('id') userId: string,
    @Param('id', { schema: uuidParam }) id: string,
  ) {
    await this.accounts.remove(userId, id);
  }
}
