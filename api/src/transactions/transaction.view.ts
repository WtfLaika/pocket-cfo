import { toMinorNumber } from '../common/money/money.js';
import type { Transaction } from '../generated/prisma/client.js';

export interface TransactionView {
  id: string;
  accountId: string;
  merchant: string;
  category: Transaction['category'];
  amountMinor: number;
  occurredAt: string;
  note: string | null;
  isRecurring: boolean;
  source: Transaction['source'];
}

export function toTransactionView(transaction: Transaction): TransactionView {
  return {
    id: transaction.id,
    accountId: transaction.accountId,
    merchant: transaction.merchant,
    category: transaction.category,
    amountMinor: toMinorNumber(transaction.amountMinor),
    occurredAt: transaction.occurredAt.toISOString(),
    note: transaction.note,
    isRecurring: transaction.isRecurring,
    source: transaction.source,
  };
}
