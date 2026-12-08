import { Controller, Get, Header, Query, StreamableFile } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';

import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { exportQuerySchema, type ExportQuery } from './exports.schemas.js';
import { ExportsService } from './exports.service.js';

const stamp = () => new Date().toISOString().slice(0, 10);

@ApiTags('exports')
@ApiBearerAuth()
@Controller('exports')
export class ExportsController {
  constructor(private readonly exports: ExportsService) {}

  @Get('transactions.csv')
  @Header('Cache-Control', 'no-store')
  async csv(
    @CurrentUser('id') userId: string,
    @Query({ schema: exportQuerySchema }) query: ExportQuery,
  ) {
    const stream = await this.exports.csvStream(
      userId,
      this.exports.resolveRange(query),
    );
    return new StreamableFile(stream, {
      type: 'text/csv; charset=utf-8',
      disposition: `attachment; filename="pocket-cfo-transactions-${stamp()}.csv"`,
    });
  }

  @Get('report.pdf')
  @Header('Cache-Control', 'no-store')
  async pdf(
    @CurrentUser('id') userId: string,
    @Query({ schema: exportQuerySchema }) query: ExportQuery,
  ) {
    const stream = await this.exports.pdfStream(
      userId,
      this.exports.resolveRange(query),
    );
    return new StreamableFile(stream, {
      type: 'application/pdf',
      disposition: `attachment; filename="pocket-cfo-report-${stamp()}.pdf"`,
    });
  }
}
