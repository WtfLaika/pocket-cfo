import { BadRequestException } from '@nestjs/common';

import { decodeCursor, encodeCursor } from './cursor.js';

describe('cursor', () => {
  it('round-trips', () => {
    const cursor = {
      t: '2026-09-07T11:32:00.000Z',
      id: '01950f3a-7c1e-7b2a-9f4d-3e8a1c5b6d20',
    };
    expect(decodeCursor(encodeCursor(cursor))).toEqual(cursor);
  });

  it('rejects an id that is not a UUID', () => {
    const raw = encodeCursor({
      t: '2026-09-07T11:32:00.000Z',
      id: 'not-a-uuid',
    });
    expect(() => decodeCursor(raw)).toThrow(BadRequestException);
  });

  it.each(['-100000-01-01T00:00:00Z', '0000-01-01T00:00:00.000Z', '1'])(
    'rejects the timestamp %s',
    (t) => {
      const raw = encodeCursor({
        t,
        id: '01950f3a-7c1e-7b2a-9f4d-3e8a1c5b6d20',
      });
      expect(() => decodeCursor(raw)).toThrow(BadRequestException);
    },
  );

  it('rejects garbage', () => {
    expect(() => decodeCursor('not-a-cursor')).toThrow(BadRequestException);
  });
});
