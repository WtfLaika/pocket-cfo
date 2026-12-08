/**
 * Money is stored and computed as integer minor units (cents; whole yen for
 * JPY). The database uses BIGINT; the API exposes plain integers, which are
 * exact up to Number.MAX_SAFE_INTEGER (~90 trillion major units).
 */

export function toMinorNumber(value: bigint): number {
  if (
    value > BigInt(Number.MAX_SAFE_INTEGER) ||
    value < BigInt(Number.MIN_SAFE_INTEGER)
  ) {
    throw new RangeError(`Amount ${value} exceeds the safe integer range`);
  }
  return Number(value);
}

export function toMinorBigInt(value: number): bigint {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError(`Amount ${value} is not a safe integer`);
  }
  return BigInt(value);
}

/** Number of minor units that make one major unit, per ISO 4217. */
export function minorUnitExponent(currency: string): number {
  return currency === 'JPY' ? 0 : 2;
}

/** Formats minor units as a plain decimal string (no grouping, no symbol), e.g. -12743 -> "-127.43". */
export function formatMinorDecimal(
  minor: bigint | number,
  currency: string,
): string {
  const exponent = minorUnitExponent(currency);
  const value = BigInt(minor);
  const negative = value < 0n;
  const digits = (negative ? -value : value)
    .toString()
    .padStart(exponent + 1, '0');
  const whole = digits.slice(0, digits.length - exponent);
  const fraction = exponent > 0 ? `.${digits.slice(-exponent)}` : '';
  return `${negative ? '-' : ''}${whole}${fraction}`;
}
