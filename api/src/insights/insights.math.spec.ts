import { bucketSpending, percentChange } from './insights.math.js';

describe('insights math', () => {
  it('computes whole-percent change and handles a zero baseline', () => {
    expect(percentChange(150n, 100n)).toBe(50);
    expect(percentChange(50n, 100n)).toBe(-50);
    expect(percentChange(10n, 0n)).toBeNull();
  });

  it('buckets spending evenly across the window', () => {
    const from = new Date('2026-09-01T00:00:00Z');
    const to = new Date('2026-09-05T00:00:00Z');
    const points = bucketSpending(
      [
        { occurredAt: new Date('2026-09-01T12:00:00Z'), spendMinor: 100n },
        { occurredAt: new Date('2026-09-01T18:00:00Z'), spendMinor: 50n },
        { occurredAt: new Date('2026-09-04T23:00:00Z'), spendMinor: 25n },
        { occurredAt: new Date('2026-08-30T00:00:00Z'), spendMinor: 999n },
      ],
      from,
      to,
      4,
    );
    expect(points.map((point) => point.spendMinor)).toEqual([150, 0, 0, 25]);
  });
});
