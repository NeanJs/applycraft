CREATE TYPE "CreditPackPurchaseStatus" AS ENUM (
    'PENDING',
    'PAID',
    'FAILED',
    'CANCELED',
    'REFUNDED',
    'DISPUTED',
    'RECONCILIATION_REQUIRED'
);

CREATE TYPE "CreditAllocationSource" AS ENUM ('MONTHLY', 'PURCHASED');

CREATE TABLE "CreditPackPurchase" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "provider" TEXT NOT NULL DEFAULT 'DODO',
    "providerPaymentId" TEXT,
    "productKey" TEXT NOT NULL,
    "providerProductId" TEXT NOT NULL,
    "creditsGranted" INTEGER NOT NULL,
    "creditsUsed" INTEGER NOT NULL DEFAULT 0,
    "creditsReserved" INTEGER NOT NULL DEFAULT 0,
    "amountMinor" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'CAD',
    "status" "CreditPackPurchaseStatus" NOT NULL DEFAULT 'PENDING',
    "paidAt" TIMESTAMP(3),
    "refundedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "CreditPackPurchase_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "CreditPackPurchase_credits_check" CHECK ("creditsGranted" > 0 AND "creditsUsed" >= 0 AND "creditsReserved" >= 0),
    CONSTRAINT "CreditPackPurchase_amount_check" CHECK ("amountMinor" > 0)
);

CREATE UNIQUE INDEX "CreditPackPurchase_provider_providerPaymentId_key"
    ON "CreditPackPurchase"("provider", "providerPaymentId");
CREATE INDEX "CreditPackPurchase_userId_status_createdAt_idx"
    ON "CreditPackPurchase"("userId", "status", "createdAt");
CREATE INDEX "CreditPackPurchase_providerProductId_status_idx"
    ON "CreditPackPurchase"("providerProductId", "status");

ALTER TABLE "CreditPackPurchase"
    ADD CONSTRAINT "CreditPackPurchase_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "AiCreditAllocation" (
    "id" TEXT NOT NULL,
    "transactionId" TEXT NOT NULL,
    "source" "CreditAllocationSource" NOT NULL,
    "creditPeriodId" TEXT,
    "creditPurchaseId" TEXT,
    "credits" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AiCreditAllocation_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "AiCreditAllocation_credits_check" CHECK ("credits" > 0),
    CONSTRAINT "AiCreditAllocation_source_check" CHECK (
        ("source" = 'MONTHLY' AND "creditPeriodId" IS NOT NULL AND "creditPurchaseId" IS NULL)
        OR
        ("source" = 'PURCHASED' AND "creditPeriodId" IS NULL AND "creditPurchaseId" IS NOT NULL)
    )
);

CREATE INDEX "AiCreditAllocation_transactionId_idx"
    ON "AiCreditAllocation"("transactionId");
CREATE INDEX "AiCreditAllocation_creditPeriodId_idx"
    ON "AiCreditAllocation"("creditPeriodId");
CREATE INDEX "AiCreditAllocation_creditPurchaseId_idx"
    ON "AiCreditAllocation"("creditPurchaseId");

ALTER TABLE "AiCreditAllocation"
    ADD CONSTRAINT "AiCreditAllocation_transactionId_fkey"
    FOREIGN KEY ("transactionId") REFERENCES "AiCreditTransaction"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AiCreditAllocation"
    ADD CONSTRAINT "AiCreditAllocation_creditPeriodId_fkey"
    FOREIGN KEY ("creditPeriodId") REFERENCES "AiCreditPeriod"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AiCreditAllocation"
    ADD CONSTRAINT "AiCreditAllocation_creditPurchaseId_fkey"
    FOREIGN KEY ("creditPurchaseId") REFERENCES "CreditPackPurchase"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

INSERT INTO "AiCreditAllocation" (
    "id",
    "transactionId",
    "source",
    "creditPeriodId",
    "creditPurchaseId",
    "credits",
    "createdAt"
)
SELECT
    'legacy_monthly_' || legacy_tx."id",
    legacy_tx."id",
    'MONTHLY',
    legacy_tx."creditPeriodId",
    NULL,
    legacy_tx."credits",
    legacy_tx."createdAt"
FROM "AiCreditTransaction" AS legacy_tx;
