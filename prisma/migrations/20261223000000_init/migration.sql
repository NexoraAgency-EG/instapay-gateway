-- CreateTable
CREATE TABLE "GatewaySettings" (
    "id" TEXT NOT NULL PRIMARY KEY DEFAULT 'default',
    "merchantName" TEXT NOT NULL DEFAULT 'NileCraft Store',
    "ipaAddress" TEXT NOT NULL DEFAULT 'nilecraft@instapay',
    "instapayLink" TEXT,
    "brandColor" TEXT NOT NULL DEFAULT '#5B2D82',
    "verificationMode" TEXT NOT NULL DEFAULT 'HYBRID',
    "autoApproveOnSmsMatch" BOOLEAN NOT NULL DEFAULT true,
    "autoApproveOnOcrMatch" BOOLEAN NOT NULL DEFAULT false,
    "enableUniqueCents" BOOLEAN NOT NULL DEFAULT true,
    "sessionExpiryMinutes" INTEGER NOT NULL DEFAULT 30,
    "smsWebhookSecret" TEXT NOT NULL DEFAULT '',
    "allowedSmsSenders" TEXT NOT NULL DEFAULT '',
    "maxAutoApprovePiasters" INTEGER DEFAULT 100000,
    "telegramBotToken" TEXT,
    "telegramChatId" TEXT,
    "ocrProvider" TEXT NOT NULL DEFAULT 'NONE',
    "ocrApiKey" TEXT,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "ApiKey" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "keyPrefix" TEXT NOT NULL,
    "keyHash" TEXT NOT NULL,
    "webhookUrl" TEXT,
    "webhookSecret" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "lastUsedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "PaymentSession" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "orderRef" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "instapayLink" TEXT,
    "amountPiasters" INTEGER NOT NULL,
    "uniqueSuffixPiasters" INTEGER NOT NULL DEFAULT 0,
    "payablePiasters" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'EGP',
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "verificationMethod" TEXT,
    "isPaymentLink" BOOLEAN NOT NULL DEFAULT false,
    "customerName" TEXT,
    "customerEmail" TEXT,
    "customerPhone" TEXT,
    "successUrl" TEXT,
    "cancelUrl" TEXT,
    "metadata" TEXT,
    "senderIpa" TEXT,
    "transactionRef" TEXT,
    "receiptImageName" TEXT,
    "ocrExtractedJson" TEXT,
    "reviewNote" TEXT,
    "apiKeyId" TEXT,
    "expiresAt" DATETIME NOT NULL,
    "paidAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "payButtonId" TEXT,
    CONSTRAINT "PaymentSession_apiKeyId_fkey" FOREIGN KEY ("apiKeyId") REFERENCES "ApiKey" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "PaymentSession_payButtonId_fkey" FOREIGN KEY ("payButtonId") REFERENCES "PayButton" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "IncomingSmsLog" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "sender" TEXT NOT NULL,
    "rawMessage" TEXT NOT NULL,
    "parsedAmountPiasters" INTEGER,
    "parsedRef" TEXT,
    "parsedSenderIpa" TEXT,
    "matchedSessionId" TEXT,
    "status" TEXT NOT NULL,
    "notes" TEXT,
    "source" TEXT NOT NULL DEFAULT 'SMS',
    "parsedBalancePiasters" INTEGER,
    "deviceId" TEXT,
    "eventId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "IncomingSmsLog_matchedSessionId_fkey" FOREIGN KEY ("matchedSessionId") REFERENCES "PaymentSession" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "IncomingSmsLog_deviceId_fkey" FOREIGN KEY ("deviceId") REFERENCES "Device" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Device" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "smsSenders" TEXT NOT NULL DEFAULT '',
    "appPackages" TEXT NOT NULL DEFAULT '',
    "appVersion" TEXT,
    "batteryPercent" INTEGER,
    "queuedMessages" INTEGER NOT NULL DEFAULT 0,
    "problem" TEXT,
    "lastSeenAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "offlineAlertedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "DevicePairing" (
    "codeHash" TEXT NOT NULL PRIMARY KEY,
    "expiresAt" DATETIME NOT NULL,
    "usedAt" DATETIME
);

-- CreateTable
CREATE TABLE "BankBalance" (
    "sender" TEXT NOT NULL PRIMARY KEY,
    "balancePiasters" INTEGER NOT NULL,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "PayButton" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "title" TEXT NOT NULL,
    "amountPiasters" INTEGER NOT NULL,
    "successUrl" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "WebhookDelivery" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "sessionId" TEXT NOT NULL,
    "event" TEXT NOT NULL,
    "targetUrl" TEXT NOT NULL,
    "payload" TEXT NOT NULL,
    "signature" TEXT NOT NULL,
    "statusCode" INTEGER,
    "responseBody" TEXT,
    "delivered" BOOLEAN NOT NULL DEFAULT false,
    "attempts" INTEGER NOT NULL DEFAULT 1,
    "nextAttemptAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "WebhookDelivery_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "PaymentSession" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "ApiKey_keyHash_key" ON "ApiKey"("keyHash");

-- CreateIndex
CREATE INDEX "PaymentSession_status_payablePiasters_idx" ON "PaymentSession"("status", "payablePiasters");

-- CreateIndex
CREATE INDEX "PaymentSession_orderRef_idx" ON "PaymentSession"("orderRef");

-- CreateIndex
CREATE INDEX "PaymentSession_createdAt_idx" ON "PaymentSession"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "IncomingSmsLog_eventId_key" ON "IncomingSmsLog"("eventId");

-- CreateIndex
CREATE INDEX "IncomingSmsLog_createdAt_idx" ON "IncomingSmsLog"("createdAt");

-- CreateIndex
CREATE INDEX "IncomingSmsLog_parsedAmountPiasters_createdAt_idx" ON "IncomingSmsLog"("parsedAmountPiasters", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Device_tokenHash_key" ON "Device"("tokenHash");

-- CreateIndex
CREATE INDEX "WebhookDelivery_sessionId_idx" ON "WebhookDelivery"("sessionId");

-- CreateIndex
CREATE INDEX "WebhookDelivery_nextAttemptAt_idx" ON "WebhookDelivery"("nextAttemptAt");

