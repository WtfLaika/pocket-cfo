import { addMonthsUtc, DAY_MS } from '../common/dates.js';
import type { TransactionCategory } from '../generated/prisma/client.js';

export interface DetectableTransaction {
  merchant: string;
  category: TransactionCategory;
  amountMinor: bigint;
  occurredAt: Date;
  isRecurring: boolean;
}

export interface DetectedRecurring {
  merchant: string;
  category: TransactionCategory;
  amountMinor: bigint;
  previousAmountMinor: bigint | null;
  nextDate: Date;
}

const MONTHLY_GAP_DAYS = { min: 24, max: 37 };

function isMonthlyCadence(sorted: DetectableTransaction[]): boolean {
  if (sorted.length < 2) return false;
  return sorted.slice(1).every((current, index) => {
    const gapDays =
      (current.occurredAt.getTime() - sorted[index]!.occurredAt.getTime()) /
      DAY_MS;
    return gapDays >= MONTHLY_GAP_DAYS.min && gapDays <= MONTHLY_GAP_DAYS.max;
  });
}

/**
 * Pure detection of monthly recurring payments: a merchant qualifies when the
 * user flagged a charge as recurring, or when its charges repeat roughly
 * monthly. A price change is reported for charges whose latest amount differs
 * from the one before it.
 */
export function detectRecurring(
  transactions: DetectableTransaction[],
): DetectedRecurring[] {
  const byMerchant = new Map<string, DetectableTransaction[]>();
  for (const transaction of transactions) {
    const key = detectedKeyOf(transaction.merchant);
    byMerchant.set(key, [...(byMerchant.get(key) ?? []), transaction]);
  }

  const detected: DetectedRecurring[] = [];
  for (const group of byMerchant.values()) {
    const sorted = [...group].sort(
      (a, b) => a.occurredAt.getTime() - b.occurredAt.getTime(),
    );
    const flagged = sorted.some((transaction) => transaction.isRecurring);
    if (!flagged && !isMonthlyCadence(sorted)) continue;

    const latest = sorted.at(-1)!;
    const previous = sorted.at(-2);
    detected.push({
      merchant: latest.merchant,
      category: latest.category,
      amountMinor: latest.amountMinor,
      // Only charges can "go up in price"; income amounts naturally vary.
      previousAmountMinor:
        latest.amountMinor < 0n &&
        previous &&
        previous.amountMinor !== latest.amountMinor
          ? previous.amountMinor
          : null,
      nextDate: addMonthsUtc(latest.occurredAt, 1),
    });
  }
  return detected;
}

/** Merchants that differ only in case or surrounding spaces are the same merchant. */
export function detectedKeyOf(merchant: string): string {
  return merchant.trim().toLowerCase();
}
