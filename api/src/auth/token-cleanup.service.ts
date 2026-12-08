import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';

import { TokenService } from './token.service.js';

@Injectable()
export class TokenCleanupService {
  private readonly logger = new Logger(TokenCleanupService.name);

  constructor(private readonly tokens: TokenService) {}

  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async purgeExpiredRefreshTokens() {
    const removed = await this.tokens.deleteExpired();
    if (removed > 0)
      this.logger.log(`Purged ${removed} expired refresh tokens`);
  }
}
