import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';

import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { uuidParam } from '../common/finance.js';
import { SyncService } from './sync.service.js';

@ApiTags('sync')
@ApiBearerAuth()
@Controller('sync')
export class SyncController {
  constructor(private readonly sync: SyncService) {}

  /** Queues a sync for every account. Progress arrives via GET /sync/status or the realtime socket. */
  @HttpCode(HttpStatus.ACCEPTED)
  @Post()
  syncAll(@CurrentUser('id') userId: string) {
    return this.sync.requestSync(userId);
  }

  @HttpCode(HttpStatus.ACCEPTED)
  @Post('accounts/:id')
  syncAccount(
    @CurrentUser('id') userId: string,
    @Param('id', { schema: uuidParam }) id: string,
  ) {
    return this.sync.requestSync(userId, id);
  }

  @Get('status')
  status(@CurrentUser('id') userId: string) {
    return this.sync.status(userId);
  }
}
