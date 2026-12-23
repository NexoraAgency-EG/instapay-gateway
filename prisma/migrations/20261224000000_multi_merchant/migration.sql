-- CreateTable
CREATE TABLE "Merchant" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "contactName" TEXT,
    "phone" TEXT,
    "about" TEXT,
    "approvedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "merchantId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "tokenVersion" INTEGER NOT NULL DEFAULT 0,
    "lastLoginAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "User_merchantId_fkey" FOREIGN KEY ("merchantId") REFERENCES "Merchant" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- Everything recorded so far belongs to the one business that used this gateway.
INSERT INTO "Merchant" ("id", "name", "status", "approvedAt")
SELECT 'default', COALESCE((SELECT "merchantName" FROM "GatewaySettings" WHERE "id" = 'default'), 'My Store'), 'ACTIVE', strftime('%s','now') * 1000
WHERE EXISTS (SELECT 1 FROM "GatewaySettings") OR EXISTS (SELECT 1 FROM "PaymentSession") OR EXISTS (SELECT 1 FROM "ApiKey");

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_GatewaySettings" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "merchantName" TEXT NOT NULL,
    "ipaAddress" TEXT NOT NULL DEFAULT '',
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
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "GatewaySettings_id_fkey" FOREIGN KEY ("id") REFERENCES "Merchant" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_GatewaySettings" ("allowedSmsSenders", "autoApproveOnOcrMatch", "autoApproveOnSmsMatch", "brandColor", "enableUniqueCents", "id", "instapayLink", "ipaAddress", "maxAutoApprovePiasters", "merchantName", "ocrApiKey", "ocrProvider", "sessionExpiryMinutes", "smsWebhookSecret", "telegramBotToken", "telegramChatId", "updatedAt", "verificationMode") SELECT "allowedSmsSenders", "autoApproveOnOcrMatch", "autoApproveOnSmsMatch", "brandColor", "enableUniqueCents", "id", "instapayLink", "ipaAddress", "maxAutoApprovePiasters", "merchantName", "ocrApiKey", "ocrProvider", "sessionExpiryMinutes", "smsWebhookSecret", "telegramBotToken", "telegramChatId", "updatedAt", "verificationMode" FROM "GatewaySettings";
DROP TABLE "GatewaySettings";
ALTER TABLE "new_GatewaySettings" RENAME TO "GatewaySettings";
CREATE TABLE "new_ApiKey" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "merchantId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "keyPrefix" TEXT NOT NULL,
    "keyHash" TEXT NOT NULL,
    "webhookUrl" TEXT,
    "webhookSecret" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "lastUsedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ApiKey_merchantId_fkey" FOREIGN KEY ("merchantId") REFERENCES "Merchant" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_ApiKey" ("merchantId", "createdAt", "id", "isActive", "keyHash", "keyPrefix", "lastUsedAt", "name", "webhookSecret", "webhookUrl") SELECT 'default', "createdAt", "id", "isActive", "keyHash", "keyPrefix", "lastUsedAt", "name", "webhookSecret", "webhookUrl" FROM "ApiKey";
DROP TABLE "ApiKey";
ALTER TABLE "new_ApiKey" RENAME TO "ApiKey";
CREATE UNIQUE INDEX "ApiKey_keyHash_key" ON "ApiKey"("keyHash");
CREATE TABLE "new_PaymentSession" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "merchantId" TEXT NOT NULL,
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
    CONSTRAINT "PaymentSession_merchantId_fkey" FOREIGN KEY ("merchantId") REFERENCES "Merchant" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "PaymentSession_apiKeyId_fkey" FOREIGN KEY ("apiKeyId") REFERENCES "ApiKey" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "PaymentSession_payButtonId_fkey" FOREIGN KEY ("payButtonId") REFERENCES "PayButton" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_PaymentSession" ("merchantId", "amountPiasters", "apiKeyId", "cancelUrl", "createdAt", "currency", "customerEmail", "customerName", "customerPhone", "description", "expiresAt", "id", "instapayLink", "isPaymentLink", "metadata", "ocrExtractedJson", "orderRef", "paidAt", "payButtonId", "payablePiasters", "receiptImageName", "reviewNote", "senderIpa", "status", "successUrl", "title", "transactionRef", "uniqueSuffixPiasters", "updatedAt", "verificationMethod") SELECT 'default', "amountPiasters", "apiKeyId", "cancelUrl", "createdAt", "currency", "customerEmail", "customerName", "customerPhone", "description", "expiresAt", "id", "instapayLink", "isPaymentLink", "metadata", "ocrExtractedJson", "orderRef", "paidAt", "payButtonId", "payablePiasters", "receiptImageName", "reviewNote", "senderIpa", "status", "successUrl", "title", "transactionRef", "uniqueSuffixPiasters", "updatedAt", "verificationMethod" FROM "PaymentSession";
DROP TABLE "PaymentSession";
ALTER TABLE "new_PaymentSession" RENAME TO "PaymentSession";
CREATE INDEX "PaymentSession_merchantId_status_payablePiasters_idx" ON "PaymentSession"("merchantId", "status", "payablePiasters");
CREATE INDEX "PaymentSession_merchantId_amountPiasters_createdAt_idx" ON "PaymentSession"("merchantId", "amountPiasters", "createdAt");
CREATE INDEX "PaymentSession_merchantId_createdAt_idx" ON "PaymentSession"("merchantId", "createdAt");
CREATE INDEX "PaymentSession_status_expiresAt_idx" ON "PaymentSession"("status", "expiresAt");
CREATE TABLE "new_IncomingSmsLog" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "merchantId" TEXT NOT NULL,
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
    CONSTRAINT "IncomingSmsLog_merchantId_fkey" FOREIGN KEY ("merchantId") REFERENCES "Merchant" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "IncomingSmsLog_matchedSessionId_fkey" FOREIGN KEY ("matchedSessionId") REFERENCES "PaymentSession" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "IncomingSmsLog_deviceId_fkey" FOREIGN KEY ("deviceId") REFERENCES "Device" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_IncomingSmsLog" ("merchantId", "createdAt", "deviceId", "eventId", "id", "matchedSessionId", "notes", "parsedAmountPiasters", "parsedBalancePiasters", "parsedRef", "parsedSenderIpa", "rawMessage", "sender", "source", "status") SELECT 'default', "createdAt", "deviceId", "eventId", "id", "matchedSessionId", "notes", "parsedAmountPiasters", "parsedBalancePiasters", "parsedRef", "parsedSenderIpa", "rawMessage", "sender", "source", "status" FROM "IncomingSmsLog";
DROP TABLE "IncomingSmsLog";
ALTER TABLE "new_IncomingSmsLog" RENAME TO "IncomingSmsLog";
CREATE UNIQUE INDEX "IncomingSmsLog_eventId_key" ON "IncomingSmsLog"("eventId");
CREATE INDEX "IncomingSmsLog_merchantId_createdAt_idx" ON "IncomingSmsLog"("merchantId", "createdAt");
CREATE INDEX "IncomingSmsLog_merchantId_parsedRef_idx" ON "IncomingSmsLog"("merchantId", "parsedRef");
CREATE TABLE "new_Device" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "merchantId" TEXT NOT NULL,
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
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Device_merchantId_fkey" FOREIGN KEY ("merchantId") REFERENCES "Merchant" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Device" ("merchantId", "appPackages", "appVersion", "batteryPercent", "createdAt", "id", "isActive", "lastSeenAt", "name", "offlineAlertedAt", "problem", "queuedMessages", "smsSenders", "tokenHash") SELECT 'default', "appPackages", "appVersion", "batteryPercent", "createdAt", "id", "isActive", "lastSeenAt", "name", "offlineAlertedAt", "problem", "queuedMessages", "smsSenders", "tokenHash" FROM "Device";
DROP TABLE "Device";
ALTER TABLE "new_Device" RENAME TO "Device";
CREATE UNIQUE INDEX "Device_tokenHash_key" ON "Device"("tokenHash");
CREATE TABLE "new_DevicePairing" (
    "codeHash" TEXT NOT NULL PRIMARY KEY,
    "merchantId" TEXT NOT NULL,
    "expiresAt" DATETIME NOT NULL,
    "usedAt" DATETIME,
    CONSTRAINT "DevicePairing_merchantId_fkey" FOREIGN KEY ("merchantId") REFERENCES "Merchant" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_DevicePairing" ("merchantId", "codeHash", "expiresAt", "usedAt") SELECT 'default', "codeHash", "expiresAt", "usedAt" FROM "DevicePairing";
DROP TABLE "DevicePairing";
ALTER TABLE "new_DevicePairing" RENAME TO "DevicePairing";
CREATE TABLE "new_BankBalance" (
    "sender" TEXT NOT NULL,
    "balancePiasters" INTEGER NOT NULL,
    "updatedAt" DATETIME NOT NULL,
    "merchantId" TEXT NOT NULL,

    PRIMARY KEY ("merchantId", "sender"),
    CONSTRAINT "BankBalance_merchantId_fkey" FOREIGN KEY ("merchantId") REFERENCES "Merchant" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_BankBalance" ("merchantId", "balancePiasters", "sender", "updatedAt") SELECT 'default', "balancePiasters", "sender", "updatedAt" FROM "BankBalance";
DROP TABLE "BankBalance";
ALTER TABLE "new_BankBalance" RENAME TO "BankBalance";
CREATE TABLE "new_PayButton" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "merchantId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "amountPiasters" INTEGER NOT NULL,
    "successUrl" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PayButton_merchantId_fkey" FOREIGN KEY ("merchantId") REFERENCES "Merchant" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_PayButton" ("merchantId", "amountPiasters", "createdAt", "id", "isActive", "successUrl", "title") SELECT 'default', "amountPiasters", "createdAt", "id", "isActive", "successUrl", "title" FROM "PayButton";
DROP TABLE "PayButton";
ALTER TABLE "new_PayButton" RENAME TO "PayButton";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "Merchant_status_idx" ON "Merchant"("status");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

