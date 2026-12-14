-- CreateEnum
CREATE TYPE "OrderOperation" AS ENUM ('RESERVE', 'PAY', 'RELEASE_FAILED', 'CLEAR_CART', 'CANCEL', 'REJECT');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "OrderStatus" ADD VALUE 'APPROVED';
ALTER TYPE "OrderStatus" ADD VALUE 'PROCESSING';
ALTER TYPE "OrderStatus" ADD VALUE 'REJECTED';

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "cartSnapshot" JSONB,
ADD COLUMN     "checkoutKey" TEXT,
ADD COLUMN     "completedAt" TIMESTAMP(3),
ADD COLUMN     "legacyStock" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "operation" "OrderOperation",
ADD COLUMN     "operationActor" TEXT,
ADD COLUMN     "paymentStatus" TEXT,
ADD COLUMN     "rejectionReason" TEXT,
ADD COLUMN     "requestHash" TEXT;

-- Existing reservations predate order-keyed stock records. Preserve their balances.
UPDATE "Order"
SET "legacyStock" = true,
    "paymentStatus" = CASE
        WHEN status = 'PAYMENT_FAILED' THEN 'FAILED'
        WHEN status IN ('PAID', 'SHIPPED', 'DELIVERED') AND "paymentId" IS NOT NULL THEN 'SUCCESS'
        ELSE 'UNKNOWN'
    END;

-- CreateTable
CREATE TABLE "OrderStatusHistory" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "status" "OrderStatus" NOT NULL,
    "actorId" TEXT,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OrderStatusHistory_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "OrderStatusHistory_orderId_createdAt_idx" ON "OrderStatusHistory"("orderId", "createdAt");

-- CreateIndex
CREATE INDEX "Order_completedAt_idx" ON "Order"("completedAt");

-- CreateIndex
CREATE INDEX "Order_operation_updatedAt_idx" ON "Order"("operation", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "Order_userId_checkoutKey_key" ON "Order"("userId", "checkoutKey");

-- CreateIndex
CREATE INDEX "OrderItem_productId_orderId_idx" ON "OrderItem"("productId", "orderId");

-- AddForeignKey
ALTER TABLE "OrderStatusHistory" ADD CONSTRAINT "OrderStatusHistory_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;
