import { NextResponse } from "next/server";
import { route } from "@/lib/http";
import { SESSION_STATUSES } from "@/lib/api-session";
import { getAuth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { piastersToEgp } from "@/lib/money";
import { OFFLINE_AFTER_MS } from "@/lib/devices";
import { getSettings } from "@/lib/merchants";
import { isHosted } from "@/lib/mode";
import { expireStaleSessions } from "@/lib/sessions";

const DOWNLOADS =
  "https://github.com/NexoraAgency-EG/instapay-gateway/releases/latest/download";

export const GET = route(async (req) => {
  const auth = await getAuth(req);
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!auth.merchantId) {
    return NextResponse.json({ error: "Open a merchant first", role: auth.role }, { status: 409 });
  }
  const { merchantId } = auth;

  const query = req.nextUrl.searchParams;
  const status = query.get("status") ?? "";
  const search = query.get("q")?.trim().slice(0, 100);
  const contains = { contains: search };

  await expireStaleSessions();

  const [settings, sessions, smsLogs, webhooks, apiKeys, devices, balances, payButtons, totals] = await Promise.all([
    getSettings(merchantId),
    prisma.paymentSession.findMany({
      where: {
        merchantId,
        ...(SESSION_STATUSES.includes(status) ? { status } : {}),
        ...(search
          ? {
              OR: [
                { id: search },
                { title: contains },
                { orderRef: contains },
                { customerName: contains },
                { customerPhone: contains },
                { transactionRef: contains },
                { senderIpa: contains },
              ],
            }
          : {}),
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    prisma.incomingSmsLog.findMany({
      where: { merchantId },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
    prisma.webhookDelivery.findMany({
      where: { session: { merchantId } },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
    prisma.apiKey.findMany({
      where: { merchantId },
      orderBy: { createdAt: "desc" },
    }),
    prisma.device.findMany({ where: { merchantId }, orderBy: { createdAt: "desc" } }),
    prisma.bankBalance.findMany({ where: { merchantId }, orderBy: { sender: "asc" } }),
    prisma.payButton.findMany({
      where: { merchantId },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    prisma.paymentSession.groupBy({
      by: ["status"],
      where: { merchantId },
      _count: true,
      _sum: { payablePiasters: true },
    }),
  ]);

  const total = (status: string) => totals.find((t) => t.status === status);
  const { telegramBotToken, ocrApiKey, ...publicSettings } = settings;

  return NextResponse.json({
    account: {
      role: auth.role,
      hosted: isHosted(),
      merchantId,
      gatewayUrl: (process.env.APP_URL || req.nextUrl.origin).replace(/\/+$/, ""),
      androidAppUrl: process.env.ANDROID_APP_URL || `${DOWNLOADS}/nexora-gateway-listener.apk`,
      woocommercePluginUrl: process.env.WOOCOMMERCE_PLUGIN_URL || `${DOWNLOADS}/nexora-instapay-gateway.zip`,
    },
    stats: {
      totalVolumeEgp: piastersToEgp(total("PAID")?._sum.payablePiasters ?? 0),
      paidCount: total("PAID")?._count ?? 0,
      underReviewCount: total("UNDER_REVIEW")?._count ?? 0,
      pendingCount: total("PENDING")?._count ?? 0,
    },
    settings: {
      ...publicSettings,
      ocrApiKeyMasked: ocrApiKey ? "••••••••" + ocrApiKey.slice(-4) : "",
      hasOcrApiKey: Boolean(ocrApiKey),
      telegramBotTokenMasked: telegramBotToken
        ? "••••••••" + telegramBotToken.slice(-6)
        : "",
      hasTelegramToken: Boolean(telegramBotToken),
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
});
