import type { Currency, Prisma } from '../generated/prisma/client.js';

/**
 * Reads the user's currency and locks the row until the transaction ends.
 * Writers of money take a `share` lock and a currency change takes an `update`
 * lock, so no amount can be written in a currency that is being replaced.
 */
export async function lockUserCurrency(
  tx: Prisma.TransactionClient,
  userId: string,
  mode: 'share' | 'update',
): Promise<Currency | undefined> {
  // Prisma has no query option for row locks.
  const rows =
    mode === 'update'
      ? await tx.$queryRaw<{ currency: Currency }[]>`
          SELECT currency FROM users WHERE id = ${userId}::uuid FOR UPDATE`
      : await tx.$queryRaw<{ currency: Currency }[]>`
          SELECT currency FROM users WHERE id = ${userId}::uuid FOR SHARE`;
  return rows[0]?.currency;
}
