import { BadRequestException } from '@nestjs/common';
import { z } from 'zod';

import { uuidParam } from '../finance.js';

export interface TimeCursor {
  /** ISO timestamp of the last item on the previous page. */
  t: string;
  /** Id of the last item, used as a tiebreaker for equal timestamps. */
  id: string;
}

export function encodeCursor(cursor: TimeCursor): string {
  return Buffer.from(JSON.stringify(cursor)).toString('base64url');
}

export function decodeCursor(raw: string): TimeCursor {
  try {
    const parsed = JSON.parse(
      Buffer.from(raw, 'base64url').toString('utf8'),
    ) as Partial<TimeCursor>;
    if (
      typeof parsed.t === 'string' &&
      typeof parsed.id === 'string' &&
      // Compared against a UUID column, which errors on anything else.
      uuidParam.safeParse(parsed.id).success &&
      // `Date.parse` also accepts years the database cannot hold, and ISO 8601
      // has a year zero that PostgreSQL does not.
      z.iso.datetime().safeParse(parsed.t).success &&
      !parsed.t.startsWith('0000')
    ) {
      return { t: parsed.t, id: parsed.id };
    }
  } catch {
    // fall through
  }
  throw new BadRequestException('Invalid pagination cursor');
}

export interface Page<T> {
  data: T[];
  nextCursor: string | null;
}
