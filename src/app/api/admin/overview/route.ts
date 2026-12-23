import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { piastersToEgp } from "@/lib/money";
import { OFFLINE_AFTER_MS } from "@/lib/devices";
import { expireStaleSessions, getOrCreateSettings } from "@/lib/sessions";

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await expireStaleSessions();

  const [settings, sessions, smsLogs, webhooks, apiKeys, devices, balances, payButtons] = await Promise.all([
    getOrCreateSettings(),
    prisma.paymentSession.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    prisma.incomingSmsLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
    prisma.webhookDelivery.findMany({
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
    prisma.apiKey.findMany({
      orderBy: { createdAt: "desc" },
    }),
    prisma.device.findMany({ orderBy: { createdAt: "desc" } }),
    prisma.bankBalance.findMany({ orderBy: { sender: "asc" } }),
    prisma.payButton.findMany({ orderBy: { createdAt: "desc" }, take: 100 }),
  ]);

  const paidSessions = sessions.filter((s) => s.status === "PAID");
  const totalVolumePiasters = paidSessions.reduce((acc, s) => acc + s.payablePiasters, 0);
  const underReviewCount = sessions.filter((s) => s.status === "UNDER_REVIEW").length;
  const pendingCount = sessions.filter((s) => s.status === "PENDING").length;

  return NextResponse.json({
    stats: {
      totalVolumeEgp: piastersToEgp(totalVolumePiasters),
      paidCount: paidSessions.length,
      underReviewCount,
      pendingCount,
    },
    settings: {
      ...settings,
      ocrApiKeyMasked: settings.ocrApiKey ? "••••••••" + settings.ocrApiKey.slice(-4) : "",
      hasOcrApiKey: Boolean(settings.ocrApiKey),
      telegramBotTokenMasked: settings.telegramBotToken
        ? "••••••••" + settings.telegramBotToken.slice(-6)
        : "",
      hasTelegramToken: Boolean(settings.telegramBotToken),
    },
    sessions: sessions.map((s) => ({
      ...s,
      amountEgp: piastersToEgp(s.amountPiasters),
      payableEgp: piastersToEgp(s.payablePiasters),
    })),
    smsLogs: smsLogs.map((l) => ({
      ...l,
      parsedAmountEgp: l.parsedAmountPiasters !== null ? piastersToEgp(l.parsedAmountPiasters) : null,
    })),
    webhooks,
    devices: devices.map(({ tokenHash: _tokenHash, ...d }) => ({
      ...d,
      online: Date.now() - d.lastSeenAt.getTime() < OFFLINE_AFTER_MS,
    })),
    balances,
    payButtons: payButtons.map((b) => ({ ...b, amountEgp: piastersToEgp(b.amountPiasters) })),
    apiKeys: apiKeys.map((k) => ({
      id: k.id,
      name: k.name,
      keyPrefix: k.keyPrefix,
      webhookUrl: k.webhookUrl,
      webhookSecret: k.webhookSecret,
      isActive: k.isActive,
      lastUsedAt: k.lastUsedAt,
      createdAt: k.createdAt,
    })),
  });
}
