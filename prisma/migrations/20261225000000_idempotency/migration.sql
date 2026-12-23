ALTER TABLE "PaymentSession" ADD COLUMN "idempotencyKey" TEXT;
ALTER TABLE "PaymentSession" ADD COLUMN "requestHash" TEXT;
CREATE UNIQUE INDEX "PaymentSession_apiKeyId_idempotencyKey_key" ON "PaymentSession"("apiKeyId", "idempotencyKey");
