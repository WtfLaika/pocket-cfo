import {
  nextOccurrenceAfter,
  occurrenceAt,
  startOfUtcDay,
} from './recurrence.js';

const day = (value: string) => new Date(`${value}T00:00:00.000Z`);
const iso = (date: Date) => date.toISOString().slice(0, 10);

describe('occurrenceAt', () => {
  it('steps weekly and bi-weekly by whole days', () => {
    expect(iso(occurrenceAt(day('2026-01-05'), 'WEEKLY', 3))).toBe(
      '2026-01-26',
    );
    expect(iso(occurrenceAt(day('2026-01-05'), 'BIWEEKLY', 2))).toBe(
      '2026-02-02',
    );
  });

  it('clamps month ends without drifting away from the anchor day', () => {
    const anchor = day('2026-01-31');
    expect(iso(occurrenceAt(anchor, 'MONTHLY', 1))).toBe('2026-02-28');
    expect(iso(occurrenceAt(anchor, 'MONTHLY', 2))).toBe('2026-03-31');
    expect(iso(occurrenceAt(anchor, 'MONTHLY', 3))).toBe('2026-04-30');
  });

  it('handles quarterly and yearly schedules, including Feb 29', () => {
    expect(iso(occurrenceAt(day('2026-01-31'), 'QUARTERLY', 1))).toBe(
      '2026-04-30',
    );
    expect(iso(occurrenceAt(day('2028-02-29'), 'YEARLY', 1))).toBe(
      '2029-02-28',
    );
    expect(iso(occurrenceAt(day('2028-02-29'), 'YEARLY', 4))).toBe(
      '2032-02-29',
    );
  });
});

describe('nextOccurrenceAfter', () => {
  it('returns the anchor when asked about an earlier moment', () => {
    expect(
      iso(nextOccurrenceAfter(day('2026-03-01'), 'MONTHLY', day('2026-01-01'))),
    ).toBe('2026-03-01');
  });

  it('is strictly after the given moment', () => {
    const anchor = day('2026-01-05');
    expect(iso(nextOccurrenceAfter(anchor, 'WEEKLY', anchor))).toBe(
      '2026-01-12',
    );
    expect(iso(nextOccurrenceAfter(anchor, 'WEEKLY', day('2026-01-11')))).toBe(
      '2026-01-12',
    );
    expect(iso(nextOccurrenceAfter(anchor, 'WEEKLY', day('2026-01-12')))).toBe(
      '2026-01-19',
    );
  });

  it('keeps the original day of month after a short month', () => {
    const anchor = day('2026-01-31');
    const feb = nextOccurrenceAfter(anchor, 'MONTHLY', anchor);
    expect(iso(feb)).toBe('2026-02-28');
    expect(iso(nextOccurrenceAfter(anchor, 'MONTHLY', feb))).toBe('2026-03-31');
  });

  it('works for dates far from the anchor', () => {
    expect(
      iso(
        nextOccurrenceAfter(day('2026-01-15'), 'QUARTERLY', day('2027-05-01')),
      ),
    ).toBe('2027-07-15');
    expect(
      iso(nextOccurrenceAfter(day('2026-01-15'), 'YEARLY', day('2030-01-15'))),
    ).toBe('2031-01-15');
  });
});

describe('startOfUtcDay', () => {
  it('drops the time of day', () => {
    expect(
      startOfUtcDay(new Date('2026-05-04T17:45:10.000Z')).toISOString(),
    ).toBe('2026-05-04T00:00:00.000Z');
  });
});
