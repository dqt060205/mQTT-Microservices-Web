ALTER TYPE "PaymentStatus" ADD VALUE 'PENDING';

ALTER TABLE "payments"
    ADD COLUMN "payment_url" TEXT,
    ADD COLUMN "expires_at" TIMESTAMP(3);
