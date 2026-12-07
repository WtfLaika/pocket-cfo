import { Readable } from 'node:stream';

import { Injectable } from '@nestjs/common';
import { stringify } from 'csv-stringify';
import PDFDocument from 'pdfkit';

import { DAY_MS } from '../common/dates.js';
import { formatMinorDecimal } from '../common/money/money.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { sanitizeCsvText } from './csv.js';
import type { ExportQuery } from './exports.schemas.js';

const BATCH_SIZE = 500;
const DEFAULT_RANGE_DAYS = 30;
const PDF_TRANSACTION_LIMIT = 300;

interface Range {
  from: Date;
  to: Date;
}

@Injectable()
export class ExportsService {
  constructor(private readonly prisma: PrismaService) {}

  resolveRange(query: ExportQuery, now = new Date()): Range {
    const to = query.to ?? now;
    const from =
      query.from ?? new Date(to.getTime() - DEFAULT_RANGE_DAYS * DAY_MS);
    return { from, to };
  }

  /** Streams CSV rows in batches so memory stays flat regardless of history size. */
  async csvStream(userId: string, range: Range): Promise<Readable> {
    const { currency } = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { currency: true },
    });

    const rows = async function* (this: ExportsService) {
      let cursorId: string | undefined;
      for (;;) {
        const batch = await this.prisma.transaction.findMany({
          where: { userId, occurredAt: { gte: range.from, lte: range.to } },
          include: { account: { select: { name: true } } },
          orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
          take: BATCH_SIZE,
          ...(cursorId && { cursor: { id: cursorId }, skip: 1 }),
        });
        for (const row of batch) {
          yield [
            row.occurredAt.toISOString(),
            sanitizeCsvText(row.merchant),
            row.category,
            sanitizeCsvText(row.account.name),
            formatMinorDecimal(row.amountMinor, currency),
            currency,
            sanitizeCsvText(row.note),
          ];
        }
        if (batch.length < BATCH_SIZE) return;
        cursorId = batch.at(-1)!.id;
      }
    }.call(this);

    const stringifier = stringify({
      header: true,
      columns: [
        'Date',
        'Merchant',
        'Category',
        'Account',
        'Amount',
        'Currency',
        'Note',
      ],
    });
    // Readable.from propagates generator errors to the stringifier (and the response).
    return Readable.from(rows).pipe(stringifier);
  }

  async pdfStream(userId: string, range: Range): Promise<Readable> {
    const [user, transactions] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({ where: { id: userId } }),
      this.prisma.transaction.findMany({
        where: { userId, occurredAt: { gte: range.from, lte: range.to } },
        include: { account: { select: { name: true } } },
        orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
      }),
    ]);

    let income = 0n;
    let outflow = 0n;
    const byCategory = new Map<string, bigint>();
    for (const transaction of transactions) {
      if (transaction.amountMinor > 0n) {
        income += transaction.amountMinor;
      } else {
        outflow -= transaction.amountMinor;
        byCategory.set(
          transaction.category,
          (byCategory.get(transaction.category) ?? 0n) -
            transaction.amountMinor,
        );
      }
    }
    const money = (minor: bigint) =>
      `${formatMinorDecimal(minor, user.currency)} ${user.currency}`;

    const doc = new PDFDocument({
      size: 'A4',
      margin: 48,
      info: { Title: 'Pocket CFO report' },
    });
    doc.fontSize(20).text('Pocket CFO report');
    doc
      .fontSize(10)
      .fillColor('#555555')
      .text(
        `${user.displayName} · ${range.from.toISOString().slice(0, 10)} to ${range.to.toISOString().slice(0, 10)}`,
      )
      .moveDown();

    doc.fillColor('#000000').fontSize(13).text('Summary').moveDown(0.3);
    doc.fontSize(10);
    doc.text(`Income: ${money(income)}`);
    doc.text(`Outflow: ${money(outflow)}`);
    doc.text(`Net: ${money(income - outflow)}`).moveDown();

    doc.fontSize(13).text('Spending by category').moveDown(0.3).fontSize(10);
    for (const [category, total] of [...byCategory].sort((a, b) =>
      b[1] > a[1] ? 1 : -1,
    )) {
      doc.text(`${category}: ${money(total)}`);
    }
    doc.moveDown();

    doc
      .fontSize(13)
      .text(`Transactions (${transactions.length})`)
      .moveDown(0.3)
      .fontSize(9);
    for (const transaction of transactions.slice(0, PDF_TRANSACTION_LIMIT)) {
      doc.text(
        `${transaction.occurredAt.toISOString().slice(0, 10)}  ${transaction.merchant}  ·  ${transaction.category}  ·  ${money(transaction.amountMinor)}`,
      );
    }
    if (transactions.length > PDF_TRANSACTION_LIMIT) {
      doc
        .moveDown(0.5)
        .text(
          `…and ${transactions.length - PDF_TRANSACTION_LIMIT} more. Export CSV for the full list.`,
        );
    }

    doc.end();
    return doc as unknown as Readable;
  }
}
