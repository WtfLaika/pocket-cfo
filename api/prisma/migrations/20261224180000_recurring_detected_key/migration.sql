-- DropIndex
DROP INDEX "recurring_payments_userId_source_merchant_key";

-- AlterTable
ALTER TABLE "recurring_payments" ADD COLUMN     "detectedKey" TEXT;

-- Detected rows are derived data. Keep one per merchant, ignoring case and
-- surrounding spaces, so the unique index below can be built.
DELETE FROM "recurring_payments" a
USING "recurring_payments" b
WHERE a."source" = 'DETECTED'
  AND b."source" = 'DETECTED'
  AND a."userId" = b."userId"
  AND lower(btrim(a."merchant")) = lower(btrim(b."merchant"))
  AND a."id" < b."id";

UPDATE "recurring_payments"
SET "detectedKey" = lower(btrim("merchant"))
WHERE "source" = 'DETECTED';

-- CreateIndex
-- NULL keys (scheduled payments) never collide, so they may share a merchant.
CREATE UNIQUE INDEX "recurring_payments_userId_detectedKey_key" ON "recurring_payments"("userId", "detectedKey");
