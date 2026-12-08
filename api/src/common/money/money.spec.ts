import { formatMinorDecimal, toMinorBigInt, toMinorNumber } from './money.js';

describe('money', () => {
  it('converts between bigint and number without precision loss', () => {
    expect(toMinorNumber(4_281_000n)).toBe(4_281_000);
    expect(toMinorBigInt(-12743)).toBe(-12743n);
  });

  it('rejects values outside the safe integer range', () => {
    expect(() => toMinorNumber(BigInt(Number.MAX_SAFE_INTEGER) + 1n)).toThrow(
      RangeError,
    );
    expect(() => toMinorBigInt(12.5)).toThrow(RangeError);
  });

  it('formats minor units as decimals per currency exponent', () => {
    expect(formatMinorDecimal(-12743n, 'USD')).toBe('-127.43');
    expect(formatMinorDecimal(5, 'USD')).toBe('0.05');
    expect(formatMinorDecimal(1500, 'JPY')).toBe('1500');
  });
});
