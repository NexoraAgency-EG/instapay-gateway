import { NextResponse } from "next/server";
import { readJson, route, textField } from "@/lib/http";
import { getMerchantId } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getSettings, notifyMerchant } from "@/lib/merchants";
import { normalizeInstapayLink } from "@/lib/sessions";
import { MIN_SMS_SECRET_LENGTH, PUBLISHED_SMS_SECRET } from "@/lib/secrets";
import { registerTelegramWebhook } from "@/lib/telegram";
import { parseSenderList } from "@/lib/auto-approve";

export const PATCH = route(async (req) => {
  const merchantId = await getMerchantId(req);
  if (!merchantId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const current = await getSettings(merchantId);
  const body = await readJson<{
    merchantName?: string;
    ipaAddress?: string;
    instapayLink?: string | null;
    brandColor?: string;
    verificationMode?: string;
    autoApproveOnSmsMatch?: boolean;
    autoApproveOnOcrMatch?: boolean;
    enableUniqueCents?: boolean;
    sessionExpiryMinutes?: number;
    smsWebhookSecret?: string;
    allowedSmsSenders?: string;
    maxAutoApprovePiasters?: number | null;
    telegramBotToken?: string | null;
    telegramChatId?: string | null;
    ocrProvider?: string;
    ocrApiKey?: string | null;
  }>(req);

  const data: Record<string, unknown> = {};
  if (typeof body.merchantName === "string" && body.merchantName.trim()) {
    data.merchantName = textField(body, "merchantName", 100);
  }
  if (typeof body.ipaAddress === "string" && body.ipaAddress.trim()) {
    const ipaAddress = body.ipaAddress.trim();
    if (!/^[\w.+-]{1,100}@[a-z0-9.-]{2,50}$/i.test(ipaAddress)) {
      return NextResponse.json({ error: "InstaPay address must look like name@instapay" }, { status: 400 });
    }
    data.ipaAddress = ipaAddress;
  }
  if (body.instapayLink !== undefined) {
    try {
      data.instapayLink = normalizeInstapayLink(textField(body, "instapayLink", 500));
    } catch {
      return NextResponse.json({ error: "InstaPay link is not valid" }, { status: 400 });
    }
  }
  if (typeof body.brandColor === "string" && /^#[0-9a-fA-F]{6}$/.test(body.brandColor)) {
    data.brandColor = body.brandColor;
  }
  if (
    typeof body.verificationMode === "string" &&
    ["HYBRID", "SMS_WEBHOOK", "RECEIPT_APPROVAL", "TELEGRAM_ONLY"].includes(body.verificationMode)
  ) {
    data.verificationMode = body.verificationMode;
  }
  if (typeof body.autoApproveOnSmsMatch === "boolean") {
    data.autoApproveOnSmsMatch = body.autoApproveOnSmsMatch;
  }
  if (typeof body.autoApproveOnOcrMatch === "boolean") {
    data.autoApproveOnOcrMatch = body.autoApproveOnOcrMatch;
  }
  if (typeof body.enableUniqueCents === "boolean") {
    data.enableUniqueCents = body.enableUniqueCents;
  }
  if (typeof body.sessionExpiryMinutes === "number" && body.sessionExpiryMinutes >= 5) {
    data.sessionExpiryMinutes = Math.min(1440, Math.round(body.sessionExpiryMinutes));
  }
  if (typeof body.smsWebhookSecret === "string" && body.smsWebhookSecret.trim()) {
    const secret = body.smsWebhookSecret.trim();
    const isWeak = secret === PUBLISHED_SMS_SECRET || secret.length < MIN_SMS_SECRET_LENGTH;
    if (secret !== current.smsWebhookSecret && isWeak) {
      return NextResponse.json(
        { error: `SMS webhook secret must be private and at least ${MIN_SMS_SECRET_LENGTH} characters` },
        { status: 400 }
      );
    }
    data.smsWebhookSecret = secret;
  }
  if (typeof body.allowedSmsSenders === "string") {
    data.allowedSmsSenders = parseSenderList(body.allowedSmsSenders).join(", ");
  }
  if (body.maxAutoApprovePiasters !== undefined) {
    const limit = body.maxAutoApprovePiasters;
    if (limit !== null && (!Number.isSafeInteger(limit) || limit < 0 || limit > 1_000_000_000)) {
      return NextResponse.json({ error: "Auto-approve limit is not a valid amount" }, { status: 400 });
    }
    data.maxAutoApprovePiasters = limit;
  }
  const botTokenInput = textField(body, "telegramBotToken", 200);
  if (body.telegramBotToken !== undefined && !botTokenInput?.startsWith("••••")) {
    const botToken = botTokenInput ?? null;
    if (botToken && !/^\d+:[\w-]+$/.test(botToken)) {
      return NextResponse.json({ error: "Telegram bot token is not valid" }, { status: 400 });
    }
    data.telegramBotToken = botToken;
  }
  if (body.telegramChatId !== undefined) {
    data.telegramChatId = textField(body, "telegramChatId", 100) ?? null;
  }
  if (
    typeof body.ocrProvider === "string" &&
    ["NONE", "OPENAI_VISION", "GEMINI_VISION"].includes(body.ocrProvider)
  ) {
    data.ocrProvider = body.ocrProvider;
  }
  const ocrApiKey = textField(body, "ocrApiKey", 300);
  if (body.ocrApiKey !== undefined && !ocrApiKey?.startsWith("••••")) {
    data.ocrApiKey = ocrApiKey ?? null;
  }

  // Sent to the chat known before this change, so a stolen login cannot hide it.
  if (current.ipaAddress && data.ipaAddress && data.ipaAddress !== current.ipaAddress) {
    await notifyMerchant(
      merchantId,
      `⚠️ Your InstaPay address was changed to ${data.ipaAddress}. If this was not you, change your password now.`
    );
  }

  const updated = await prisma.gatewaySettings.update({
    where: { id: merchantId },
    data,
  });

  const telegramWarning =
    updated.telegramBotToken && updated.telegramChatId
      ? await registerTelegramWebhook(updated.telegramBotToken, process.env.APP_URL, merchantId)
      : null;

  return NextResponse.json({ ok: true, telegramWarning });
});
