import { randomInt } from 'node:crypto';

import { Injectable } from '@nestjs/common';

import type { TransactionCategory } from '../generated/prisma/client.js';

export interface BankTransaction {
  merchant: string;
  category: TransactionCategory;
  /** Signed minor units. */
  amountMinor: number;
  occurredAt: Date;
}

export class BankConnectionError extends Error {
  constructor(bank: string) {
    super(`Could not reach ${bank}`);
    this.name = 'BankConnectionError';
  }
}

const CATALOG: {
  merchant: string;
  category: TransactionCategory;
  min: number;
  max: number;
}[] = [
  { merchant: 'Trader Joe’s', category: 'GROCERIES', min: 1800, max: 9500 },
  { merchant: 'Blue Bottle Coffee', category: 'DINING', min: 450, max: 1400 },
  { merchant: 'Chipotle', category: 'DINING', min: 900, max: 2200 },
  { merchant: 'Lyft', category: 'TRANSPORT', min: 800, max: 3800 },
  { merchant: 'CVS Pharmacy', category: 'HEALTH', min: 600, max: 4200 },
  { merchant: 'GitHub', category: 'SOFTWARE', min: 400, max: 2100 },
];

/**
 * Stand-in for a real aggregator (Plaid, etc.). Abstract so tests can inject
 * deterministic behaviour and a real provider can replace it later.
 */
@Injectable()
export class SimulatedBank {
  /** Probability (0-1) that one connection attempt fails. */
  protected readonly failureRate = 0.1;

  fetchActivity(bank: string, now = new Date()): BankTransaction[] {
    if (randomInt(0, 1000) < this.failureRate * 1000) {
      throw new BankConnectionError(bank);
    }
    const count = randomInt(0, 4);
    return Array.from({ length: count }, () => {
      const entry = CATALOG[randomInt(0, CATALOG.length)]!;
      return {
        merchant: entry.merchant,
        category: entry.category,
        amountMinor: -randomInt(entry.min, entry.max + 1),
        occurredAt: new Date(now.getTime() - randomInt(0, 6 * 60 * 60 * 1000)),
      };
    });
  }
}
