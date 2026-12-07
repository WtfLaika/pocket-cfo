import { describe, expect, it } from 'vitest';

import { buildStarterData } from './starter-data.js';

const now = new Date('2026-03-15T12:00:00Z');

describe('buildStarterData', () => {
  it('starts with 3000 in two-decimal currencies', () => {
    for (const currency of ['USD', 'EUR', 'GBP'] as const) {
      expect(buildStarterData(currency, now).balanceMinor).toBe(300_000n);
    }
  });

  it('uses whole yen of a comparable size for JPY', () => {
    expect(buildStarterData('JPY', now).balanceMinor).toBe(450_000n);
  });

  it('creates past transactions with both income and spending', () => {
    const { transactions } = buildStarterData('USD', now);

    expect(transactions).toHaveLength(8);
    expect(transactions.every((item) => item.occurredAt < now)).toBe(true);
    expect(transactions.some((item) => item.amountMinor > 0n)).toBe(true);
    expect(transactions.some((item) => item.amountMinor < 0n)).toBe(true);
  });
});
