-- CreateEnum
CREATE TYPE "RecurringSource" AS ENUM ('DETECTED', 'SCHEDULED');

-- AlterEnum
ALTER TYPE "TransactionSource" ADD VALUE 'RECURRING';

-- AlterEnum


ALTER TYPE "RecurringCadence" ADD VALUE 'WEEKLY';
ALTER TYPE "RecurringCadence" ADD VALUE 'BIWEEKLY';
ALTER TYPE "RecurringCadence" ADD VALUE 'QUARTERLY';
ALTER TYPE "RecurringCadence" ADD VALUE 'YEARLY';

-- DropIndex
DROP INDEX "recurring_payments_userId_merchant_key";

-- AlterTable
ALTER TABLE "transactions" ADD COLUMN     "recurringDueDate" TIMESTAMP(3),
ADD COLUMN     "recurringPaymentId" UUID;

-- AlterTable
ALTER TABLE "recurring_payments" ADD COLUMN     "accountId" UUID,
ADD COLUMN     "anchorDate" TIMESTAMP(3),
ADD COLUMN     "lastPostedAt" TIMESTAMP(3),
ADD COLUMN     "source" "RecurringSource" NOT NULL DEFAULT 'DETECTED';

-- CreateIndex
CREATE UNIQUE INDEX "transactions_recurringPaymentId_recurringDueDate_key" ON "transactions"("recurringPaymentId", "recurringDueDate");

-- CreateIndex
CREATE INDEX "recurring_payments_source_nextDate_idx" ON "recurring_payments"("source", "nextDate");

-- CreateIndex
CREATE UNIQUE INDEX "recurring_payments_userId_source_merchant_key" ON "recurring_payments"("userId", "source", "merchant");

-- AddForeignKey
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_recurringPaymentId_fkey" FOREIGN KEY ("recurringPaymentId") REFERENCES "recurring_payments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recurring_payments" ADD CONSTRAINT "recurring_payments_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

