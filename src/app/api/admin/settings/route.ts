import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getOrCreateSettings } from "@/lib/sessions";

export async function PATCH(req: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await getOrCreateSettings();
  const body = (await req.json()) as {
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
    telegramBotToken?: string | null;
    telegramChatId?: string | null;
    ocrProvider?: string;
    ocrApiKey?: string | null;
  };

  const data: Record<string, unknown> = {};
  if (typeof body.merchantName === "string" && body.merchantName.trim()) {
    data.merchantName = body.merchantName.trim();
  }
  if (typeof body.ipaAddress === "string" && body.ipaAddress.trim()) {
    data.ipaAddress = body.ipaAddress.trim();
  }
  if (body.instapayLink !== undefined) {
    data.instapayLink = body.instapayLink?.trim() || null;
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
    data.smsWebhookSecret = body.smsWebhookSecret.trim();
  }
  if (body.telegramBotToken !== undefined && !body.telegramBotToken?.startsWith("••••")) {
    data.telegramBotToken = body.telegramBotToken?.trim() || null;
  }
  if (body.telegramChatId !== undefined) {
    data.telegramChatId = body.telegramChatId?.trim() || null;
  }
  if (
    typeof body.ocrProvider === "string" &&
    ["NONE", "OPENAI_VISION", "GEMINI_VISION"].includes(body.ocrProvider)
  ) {
    data.ocrProvider = body.ocrProvider;
  }
  if (body.ocrApiKey !== undefined && !body.ocrApiKey?.startsWith("••••")) {
    data.ocrApiKey = body.ocrApiKey?.trim() || null;
  }

  const updated = await prisma.gatewaySettings.update({
    where: { id: "default" },
    data,
  });

  return NextResponse.json({ ok: true, settings: updated });
}
