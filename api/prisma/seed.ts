/**
 * Idempotent demo data that mirrors the mobile app's former mock data
 * (src/features/finance/data.ts), shifted so it always looks recent.
 *
 *   email:    demo@pocketcfo.app
 *   password: demo-password-123   (development only)
 */
import 'dotenv/config';

import { PrismaPg } from '@prisma/adapter-pg';
import argon2 from 'argon2';

import { DAY_MS } from '../src/common/dates.js';
import {
  PrismaClient,
  type TransactionCategory,
} from '../src/generated/prisma/client.js';
import {
  detectedKeyOf,
  detectRecurring,
} from '../src/recurring/recurring-detector.js';

if (
  process.env.NODE_ENV === 'production' &&
  process.env.ALLOW_PRODUCTION_SEED !== 'true'
) {
  throw new Error(
    'Refusing to seed a production database. Set ALLOW_PRODUCTION_SEED=true to override.',
  );
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

const DEMO_EMAIL = 'demo@pocketcfo.app';
const DEMO_PASSWORD = 'demo-password-123';

const accountSeeds = [
  {
    key: 'checking',
    name: 'Total Checking',
    bank: 'Chase',
    type: 'CHECKING',
    color: 'ACCENT',
    targetBalance: 842_055n,
  },
  {
    key: 'savings',
    name: 'Online Savings',
    bank: 'Ally',
    type: 'SAVINGS',
    color: 'INFO',
    targetBalance: 2_430_000n,
  },
  {
    key: 'credit',
    name: 'Gold Card',
    bank: 'Amex',
    type: 'CREDIT',
    color: 'WARNING',
    targetBalance: -124_890n,
  },
  {
    key: 'brokerage',
    name: 'Brokerage',
    bank: 'Fidelity',
    type: 'INVESTMENT',
    color: 'BRAND',
    targetBalance: 4_281_000n,
  },
] as const;

type SeedTransaction = {
  account: (typeof accountSeeds)[number]['key'];
  merchant: string;
  category: TransactionCategory;
  amountMinor: bigint;
  /** Days before "today". */
  daysAgo: number;
  hour?: number;
  isRecurring?: boolean;
  note?: string;
};

const transactionSeeds: SeedTransaction[] = [
  {
    account: 'checking',
    merchant: 'Whole Foods Market',
    category: 'GROCERIES',
    amountMinor: -12_743n,
    daysAgo: 0,
    hour: 11,
  },
  {
    account: 'credit',
    merchant: 'Netflix',
    category: 'SUBSCRIPTIONS',
    amountMinor: -1_549n,
    daysAgo: 0,
    isRecurring: true,
  },
  {
    account: 'checking',
    merchant: 'Stripe Payout',
    category: 'INCOME',
    amountMinor: 420_000n,
    daysAgo: 1,
    hour: 8,
    isRecurring: true,
    note: 'Freelance payout',
  },
  {
    account: 'credit',
    merchant: 'Sweetgreen',
    category: 'DINING',
    amountMinor: -1_875n,
    daysAgo: 1,
    hour: 13,
  },
  {
    account: 'credit',
    merchant: 'Uber',
    category: 'TRANSPORT',
    amountMinor: -2_210n,
    daysAgo: 2,
    hour: 19,
  },
  {
    account: 'credit',
    merchant: 'Spotify',
    category: 'SUBSCRIPTIONS',
    amountMinor: -999n,
    daysAgo: 2,
    isRecurring: true,
  },
  {
    account: 'checking',
    merchant: 'Con Edison',
    category: 'UTILITIES',
    amountMinor: -8_420n,
    daysAgo: 3,
    hour: 9,
    isRecurring: true,
  },
  // Earlier history: previous month's recurring charges (price change on Con Edison) and everyday spend.
  {
    account: 'checking',
    merchant: 'Con Edison',
    category: 'UTILITIES',
    amountMinor: -7_780n,
    daysAgo: 34,
    hour: 9,
    isRecurring: true,
  },
  {
    account: 'credit',
    merchant: 'Netflix',
    category: 'SUBSCRIPTIONS',
    amountMinor: -1_549n,
    daysAgo: 30,
    isRecurring: true,
  },
  {
    account: 'credit',
    merchant: 'Spotify',
    category: 'SUBSCRIPTIONS',
    amountMinor: -999n,
    daysAgo: 32,
    isRecurring: true,
  },
  {
    account: 'checking',
    merchant: 'Stripe Payout',
    category: 'INCOME',
    amountMinor: 380_000n,
    daysAgo: 31,
    hour: 8,
    isRecurring: true,
    note: 'Freelance payout',
  },
  {
    account: 'checking',
    merchant: 'Trader Joe’s',
    category: 'GROCERIES',
    amountMinor: -6_412n,
    daysAgo: 6,
  },
  {
    account: 'checking',
    merchant: 'Whole Foods Market',
    category: 'GROCERIES',
    amountMinor: -9_820n,
    daysAgo: 12,
  },
  {
    account: 'checking',
    merchant: 'Trader Joe’s',
    category: 'GROCERIES',
    amountMinor: -7_340n,
    daysAgo: 19,
  },
  {
    account: 'checking',
    merchant: 'Whole Foods Market',
    category: 'GROCERIES',
    amountMinor: -8_105n,
    daysAgo: 26,
  },
  {
    account: 'credit',
    merchant: 'Chipotle',
    category: 'DINING',
    amountMinor: -1_480n,
    daysAgo: 5,
  },
  {
    account: 'credit',
    merchant: 'Blue Bottle Coffee',
    category: 'DINING',
    amountMinor: -690n,
    daysAgo: 8,
  },
  {
    account: 'credit',
    merchant: 'Sweetgreen',
    category: 'DINING',
    amountMinor: -1_920n,
    daysAgo: 14,
  },
  {
    account: 'credit',
    merchant: 'Shake Shack',
    category: 'DINING',
    amountMinor: -2_310n,
    daysAgo: 21,
  },
  {
    account: 'credit',
    merchant: 'Lyft',
    category: 'TRANSPORT',
    amountMinor: -1_740n,
    daysAgo: 7,
  },
  {
    account: 'credit',
    merchant: 'MetroCard',
    category: 'TRANSPORT',
    amountMinor: -3_300n,
    daysAgo: 15,
  },
  {
    account: 'credit',
    merchant: 'Uber',
    category: 'TRANSPORT',
    amountMinor: -2_650n,
    daysAgo: 23,
  },
  {
    account: 'credit',
    merchant: 'CVS Pharmacy',
    category: 'HEALTH',
    amountMinor: -2_499n,
    daysAgo: 9,
  },
  {
    account: 'credit',
    merchant: 'GitHub',
    category: 'SOFTWARE',
    amountMinor: -400n,
    daysAgo: 10,
  },
  {
    account: 'checking',
    merchant: 'Stripe Payout',
    category: 'INCOME',
    amountMinor: 120_000n,
    daysAgo: 17,
    hour: 8,
    note: 'Consulting',
  },
  // The 30 days before that, so period-over-period insights have a baseline.
  {
    account: 'checking',
    merchant: 'Whole Foods Market',
    category: 'GROCERIES',
    amountMinor: -14_260n,
    daysAgo: 36,
  },
  {
    account: 'checking',
    merchant: 'Trader Joe’s',
    category: 'GROCERIES',
    amountMinor: -8_930n,
    daysAgo: 43,
  },
  {
    account: 'checking',
    merchant: 'Whole Foods Market',
    category: 'GROCERIES',
    amountMinor: -11_480n,
    daysAgo: 51,
  },
  {
    account: 'credit',
    merchant: 'Chipotle',
    category: 'DINING',
    amountMinor: -1_620n,
    daysAgo: 38,
  },
  {
    account: 'credit',
    merchant: 'Sweetgreen',
    category: 'DINING',
    amountMinor: -2_040n,
    daysAgo: 46,
  },
  {
    account: 'credit',
    merchant: 'Uber',
    category: 'TRANSPORT',
    amountMinor: -3_120n,
    daysAgo: 40,
  },
  {
    account: 'credit',
    merchant: 'Lyft',
    category: 'TRANSPORT',
    amountMinor: -1_980n,
    daysAgo: 55,
  },
  {
    account: 'credit',
    merchant: 'CVS Pharmacy',
    category: 'HEALTH',
    amountMinor: -3_875n,
    daysAgo: 48,
  },
];

const budgetSeeds: { category: TransactionCategory; limit: bigint }[] = [
  { category: 'GROCERIES', limit: 50_000n },
  { category: 'DINING', limit: 30_000n },
  { category: 'TRANSPORT', limit: 15_000n },
  { category: 'SUBSCRIPTIONS', limit: 8_000n },
  { category: 'HEALTH', limit: 20_000n },
];

function daysAgo(days: number, hour = 12): Date {
  const date = new Date(Date.now() - days * DAY_MS);
  date.setUTCHours(hour, 0, 0, 0);
  return date;
}

async function main() {
  const user = await prisma.user.upsert({
    where: { email: DEMO_EMAIL },
    update: {},
    create: {
      email: DEMO_EMAIL,
      displayName: 'Demo User',
      passwordHash: await argon2.hash(DEMO_PASSWORD, { type: argon2.argon2id }),
      currency: 'USD',
      locale: 'en',
      onboardingCompletedAt: new Date(),
    },
  });

  // Reset only the demo user's finance data so the seed can be re-run safely.
  await prisma.$transaction([
    prisma.syncEvent.deleteMany({ where: { userId: user.id } }),
    prisma.transaction.deleteMany({ where: { userId: user.id } }),
    prisma.recurringPayment.deleteMany({ where: { userId: user.id } }),
    prisma.budget.deleteMany({ where: { userId: user.id } }),
    prisma.account.deleteMany({ where: { userId: user.id } }),
  ]);

  const accountIds = new Map<string, string>();
  for (const [index, seed] of accountSeeds.entries()) {
    const account = await prisma.account.create({
      data: {
        userId: user.id,
        name: seed.name,
        bank: seed.bank,
        type: seed.type,
        color: seed.color,
        currency: 'USD',
        // Balances match the app's former mock values; the ledger below is a recent slice, not full history.
        balanceMinor: seed.targetBalance,
        lastSyncedAt: new Date(Date.now() - [2, 5, 0, 60][index]! * 60_000),
        createdAt: new Date(Date.now() - (accountSeeds.length - index) * 1000),
      },
    });
    accountIds.set(seed.key, account.id);
  }

  await prisma.transaction.createMany({
    data: transactionSeeds.map((seed) => ({
      userId: user.id,
      accountId: accountIds.get(seed.account)!,
      merchant: seed.merchant,
      category: seed.category,
      amountMinor: seed.amountMinor,
      occurredAt: daysAgo(seed.daysAgo, seed.hour),
      isRecurring: seed.isRecurring ?? false,
      note: seed.note,
    })),
  });

  await prisma.budget.createMany({
    data: budgetSeeds.map((budget) => ({
      userId: user.id,
      category: budget.category,
      limitMinor: budget.limit,
    })),
  });

  const detected = detectRecurring(
    await prisma.transaction.findMany({
      where: { userId: user.id },
      select: {
        merchant: true,
        category: true,
        amountMinor: true,
        occurredAt: true,
        isRecurring: true,
      },
    }),
  );
  await prisma.recurringPayment.createMany({
    data: detected.map((item) => ({
      userId: user.id,
      detectedKey: detectedKeyOf(item.merchant),
      ...item,
    })),
  });

  console.log(`Seeded demo user ${DEMO_EMAIL} (password: ${DEMO_PASSWORD})`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
