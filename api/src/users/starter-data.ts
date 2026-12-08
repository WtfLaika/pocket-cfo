import { DAY_MS } from '../common/dates.js';
import { minorUnitExponent } from '../common/money/money.js';
import type {
  Currency,
  Prisma,
  TransactionCategory,
} from '../generated/prisma/client.js';

const HOUR_MS = DAY_MS / 24;
const STARTING_BALANCE = 3_000;

interface Template {
  merchant: string;
  category: TransactionCategory;
  /** In dollar-sized units; negative for spending. */
  amount: number;
  daysAgo: number;
}

const templates: readonly Template[] = [
  { merchant: 'Corner Coffee', category: 'DINING', amount: -4.8, daysAgo: 0 },
  {
    merchant: 'Fresh Market',
    category: 'GROCERIES',
    amount: -86.35,
    daysAgo: 1,
  },
  { merchant: 'City Transit', category: 'TRANSPORT', amount: -32, daysAgo: 2 },
  {
    merchant: 'Streamflix',
    category: 'SUBSCRIPTIONS',
    amount: -15.99,
    daysAgo: 3,
  },
  { merchant: 'Trattoria Roma', category: 'DINING', amount: -54.2, daysAgo: 4 },
  {
    merchant: 'Power & Light',
    category: 'UTILITIES',
    amount: -72.4,
    daysAgo: 6,
  },
  { merchant: 'Salary', category: 'INCOME', amount: 2_500, daysAgo: 8 },
  { merchant: 'Pharmacy Plus', category: 'HEALTH', amount: -23.15, daysAgo: 9 },
];

/** Converts a dollar-sized amount to minor units of a comparable size. */
function toStarterMinor(amount: number, currency: Currency): bigint {
  // A yen is worth about a hundredth of a dollar, so JPY needs larger figures.
  const scale = minorUnitExponent(currency) === 0 ? 150 : 100;
  return BigInt(Math.round(amount * scale));
}

export function buildStarterData(currency: Currency, now: Date) {
  return {
    balanceMinor: toStarterMinor(STARTING_BALANCE, currency),
    transactions: templates.map(({ amount, daysAgo, ...rest }) => ({
      ...rest,
      amountMinor: toStarterMinor(amount, currency),
      occurredAt: new Date(now.getTime() - daysAgo * DAY_MS - HOUR_MS),
    })),
  };
}

/**
 * Gives a new user something to look at. Does nothing once the user has any
 * transaction, so real history is never mixed with sample data.
 */
export async function seedStarterData(
  tx: Prisma.TransactionClient,
  userId: string,
  currency: Currency,
): Promise<void> {
  if (await tx.transaction.findFirst({ where: { userId } })) return;

  const now = new Date();
  const { balanceMinor, transactions } = buildStarterData(currency, now);

  // Onboarding may already have created an (empty) account; reuse it.
  const existing = await tx.account.findFirst({
    where: { userId },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  });
  const account =
    existing ??
    (await tx.account.create({
      data: {
        userId,
        name: 'Checking',
        bank: 'Pocket CFO',
        type: 'CHECKING',
        currency,
        lastSyncedAt: now,
      },
    }));

  // The balance is the figure after the sample history, not before it.
  if (account.balanceMinor === 0n) {
    await tx.account.updateMany({
      where: { id: account.id, userId },
      data: { balanceMinor },
    });
  }
  await tx.transaction.createMany({
    data: transactions.map((transaction) => ({
      ...transaction,
      userId,
      accountId: account.id,
    })),
  });
}
