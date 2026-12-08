import { toMinorNumber } from '../common/money/money.js';
import type { Account } from '../generated/prisma/client.js';

export interface AccountView {
  id: string;
  name: string;
  bank: string;
  type: Account['type'];
  color: Account['color'];
  balanceMinor: number;
  currency: Account['currency'];
  syncStatus: Account['syncStatus'];
  lastSyncedAt: string | null;
  lastSyncError: string | null;
}

export function toAccountView(account: Account): AccountView {
  return {
    id: account.id,
    name: account.name,
    bank: account.bank,
    type: account.type,
    color: account.color,
    balanceMinor: toMinorNumber(account.balanceMinor),
    currency: account.currency,
    syncStatus: account.syncStatus,
    lastSyncedAt: account.lastSyncedAt?.toISOString() ?? null,
    lastSyncError: account.lastSyncError,
  };
}
