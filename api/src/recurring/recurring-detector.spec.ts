import {
  detectRecurring,
  type DetectableTransaction,
} from './recurring-detector.js';

const tx = (
  merchant: string,
  date: string,
  amountMinor: bigint,
  isRecurring = false,
): DetectableTransaction => ({
  merchant,
  category: 'UTILITIES',
  amountMinor,
  occurredAt: new Date(date),
  isRecurring,
});

describe('detectRecurring', () => {
  it('detects monthly charges and reports a price change', () => {
    const [result] = detectRecurring([
      tx('Con Edison', '2026-08-04T09:00:00Z', -7780n),
      tx('Con Edison', '2026-09-04T09:00:00Z', -8420n),
    ]);
    expect(result).toMatchObject({
      merchant: 'Con Edison',
      amountMinor: -8420n,
      previousAmountMinor: -7780n,
    });
    expect(result!.nextDate.toISOString()).toBe('2026-10-04T09:00:00.000Z');
  });

  it('trusts the recurring flag on a single charge', () => {
    const results = detectRecurring([
      tx('Netflix', '2026-09-07T00:00:00Z', -1549n, true),
    ]);
    expect(results).toHaveLength(1);
    expect(results[0]!.previousAmountMinor).toBeNull();
  });

  it('does not report price changes for varying income', () => {
    const [result] = detectRecurring([
      tx('Stripe Payout', '2026-08-06T08:00:00Z', 380_000n, true),
      tx('Stripe Payout', '2026-09-06T08:00:00Z', 420_000n, true),
    ]);
    expect(result!.previousAmountMinor).toBeNull();
  });

  it('ignores irregular one-off merchants', () => {
    expect(
      detectRecurring([
        tx('Uber', '2026-09-01T10:00:00Z', -2210n),
        tx('Uber', '2026-09-03T10:00:00Z', -1500n),
      ]),
    ).toEqual([]);
  });
});
