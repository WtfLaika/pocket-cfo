export interface TrendPoint {
  start: string;
  end: string;
  spendMinor: number;
}

/** Whole-percent change from `previous` to `current`; null when there is no baseline. */
export function percentChange(
  current: bigint,
  previous: bigint,
): number | null {
  if (previous === 0n) return null;
  const delta =
    ((current - previous) * 100n) / (previous < 0n ? -previous : previous);
  return Number(delta);
}

/**
 * Splits [from, to) into `buckets` equal slices and sums spending (positive
 * numbers) per slice. Rows outside the window are ignored.
 */
export function bucketSpending(
  rows: { occurredAt: Date; spendMinor: bigint }[],
  from: Date,
  to: Date,
  buckets: number,
): TrendPoint[] {
  const span = to.getTime() - from.getTime();
  const width = span / buckets;
  const totals = Array.from({ length: buckets }, () => 0n);

  for (const row of rows) {
    const offset = row.occurredAt.getTime() - from.getTime();
    if (offset < 0 || offset >= span) continue;
    totals[Math.floor(offset / width)]! += row.spendMinor;
  }

  return totals.map((total, index) => ({
    start: new Date(from.getTime() + index * width).toISOString(),
    end: new Date(from.getTime() + (index + 1) * width).toISOString(),
    spendMinor: Number(total),
  }));
}
