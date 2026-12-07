import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';

import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { insightsQuerySchema, type InsightsQuery } from './insights.schemas.js';
import { InsightsService } from './insights.service.js';

@ApiTags('insights')
@ApiBearerAuth()
@Controller('insights')
export class InsightsController {
  constructor(private readonly insights: InsightsService) {}

  @Get('summary')
  summary(
    @CurrentUser('id') userId: string,
    @Query({ schema: insightsQuerySchema }) query: InsightsQuery,
  ) {
    return this.insights.summary(userId, query.days);
  }
}
