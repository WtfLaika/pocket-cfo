import { addMonthsUtc, monthRangeUtc } from './dates.js';

describe('dates', () => {
  it('builds a half-open UTC month range', () => {
    const { start, end, month } = monthRangeUtc('2026-02');
    expect(start.toISOString()).toBe('2026-02-01T00:00:00.000Z');
    expect(end.toISOString()).toBe('2026-03-01T00:00:00.000Z');
    expect(month).toBe('2026-02');
  });

  it('defaults to the current month', () => {
    expect(
      monthRangeUtc(undefined, new Date('2026-09-15T10:00:00Z')).month,
    ).toBe('2026-09');
  });

  it('clamps the day when adding months', () => {
    expect(
      addMonthsUtc(new Date('2026-01-31T00:00:00Z'), 1).toISOString(),
    ).toBe('2026-02-28T00:00:00.000Z');
  });
});
