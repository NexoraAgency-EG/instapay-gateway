import crypto from "node:crypto";
import { prisma } from "./db";
import { egpToPiasters, pickUniqueSuffix } from "./money";
import { dispatchSessionWebhook } from "./webhooks";
import { PUBLISHED_SMS_SECRET, generateSmsWebhookSecret } from "./secrets";

export async function getOrCreateSettings() {
  const settings = await prisma.gatewaySettings.upsert({
    where: { id: "default" },
    update: {},
    create: {
      id: "default",
      merchantName: process.env.DEFAULT_MERCHANT_NAME || "NileCraft Store",
      ipaAddress: process.env.DEFAULT_IPA_ADDRESS || "nilecraft@instapay",
      smsWebhookSecret: generateSmsWebhookSecret(),
    },
  });
  if (settings.smsWebhookSecret !== PUBLISHED_SMS_SECRET) return settings;

  // Installs created before secrets were random still hold the published one.
  // Replace it; the merchant copies the new value from the dashboard to the phone.
  await prisma.gatewaySettings.updateMany({
    where: { id: "default", smsWebhookSecret: PUBLISHED_SMS_SECRET },
    data: { smsWebhookSecret: generateSmsWebhookSecret() },
  });
  return prisma.gatewaySettings.findUniqueOrThrow({ where: { id: "default" } });
}

export interface CreateSessionInput {
  amountEgp: number;
  title: string;
  description?: string;
  instapayLink?: string;
  orderRef?: string;
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
  successUrl?: string;
  cancelUrl?: string;
  metadata?: Record<string, unknown>;
  isPaymentLink?: boolean;
  apiKeyId?: string | null;
  expiryMinutes?: number;
}

export function normalizeInstapayLink(raw?: string | null): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  if (/^(https:\/\/|http:\/\/|instapay:\/\/)/i.test(trimmed)) {
    return trimmed;
  }
  if (/^ipn\.eg\//i.test(trimmed)) {
    return `https://${trimmed}`;
  }
  throw new Error("Invalid InstaPay payment link URL");
}

export async function createPaymentSession(input: CreateSessionInput) {
  const settings = await getOrCreateSettings();
  const amountPiasters = egpToPiasters(input.amountEgp);
  if (amountPiasters <= 0) {
    throw new Error("Amount must be greater than zero");
  }

  let uniqueSuffixPiasters = 0;
  if (settings.enableUniqueCents && amountPiasters % 100 === 0) {
    const activeSameBase = await prisma.paymentSession.findMany({
      where: {
        amountPiasters,
        status: { in: ["PENDING", "UNDER_REVIEW"] },
        expiresAt: { gt: new Date() },
      },
      select: { uniqueSuffixPiasters: true },
    });
    const used = new Set(activeSameBase.map((s) => s.uniqueSuffixPiasters));
    uniqueSuffixPiasters = pickUniqueSuffix(used);
  }

  const payablePiasters = amountPiasters + uniqueSuffixPiasters;
  const expiryMins = input.expiryMinutes ?? settings.sessionExpiryMinutes;
  const expiresAt = new Date(Date.now() + expiryMins * 60 * 1000);
  const id = `${input.isPaymentLink ? "pl_" : "cs_"}${crypto.randomBytes(9).toString("hex")}`;

  return prisma.paymentSession.create({
    data: {
      id,
      orderRef: input.orderRef?.trim() || null,
      title: input.title.trim(),
      description: input.description?.trim() || null,
      instapayLink: normalizeInstapayLink(input.instapayLink),
      amountPiasters,
      uniqueSuffixPiasters,
      payablePiasters,
      currency: "EGP",
      status: "PENDING",
      isPaymentLink: Boolean(input.isPaymentLink),
      customerName: input.customerName?.trim() || null,
      customerEmail: input.customerEmail?.trim() || null,
      customerPhone: input.customerPhone?.trim() || null,
      successUrl: input.successUrl?.trim() || null,
      cancelUrl: input.cancelUrl?.trim() || null,
      metadata: input.metadata ? JSON.stringify(input.metadata) : null,
      apiKeyId: input.apiKeyId ?? null,
      expiresAt,
    },
  });
}

export async function expireStaleSessions() {
  const now = new Date();
  const stale = await prisma.paymentSession.findMany({
    where: {
      status: "PENDING",
      expiresAt: { lt: now },
      isPaymentLink: false,
    },
    select: { id: true },
  });

  if (stale.length === 0) return 0;

  await prisma.paymentSession.updateMany({
    where: { id: { in: stale.map((s) => s.id) } },
    data: { status: "EXPIRED" },
  });

  return stale.length;
}

/** Statuses an automatic check (SMS or OCR) may confirm. */
const OPEN_STATUSES = ["PENDING", "UNDER_REVIEW"];

/**
 * Marks a session paid. `changed` is false when it was not in a payable status,
 * so a caller never reports or notifies a payment twice. A person (dashboard or
 * Telegram) may also confirm a late payment on an expired or rejected session.
 */
export async function markSessionPaid(params: {
  sessionId: string;
  verificationMethod: "SMS_AUTO" | "RECEIPT_OCR" | "ADMIN_MANUAL" | "TELEGRAM";
  transactionRef?: string | null;
  senderIpa?: string | null;
  reviewNote?: string | null;
}) {
  const isAutomatic =
    params.verificationMethod === "SMS_AUTO" || params.verificationMethod === "RECEIPT_OCR";

  const { count } = await prisma.paymentSession.updateMany({
    where: {
      id: params.sessionId,
      status: isAutomatic ? { in: OPEN_STATUSES } : { not: "PAID" },
    },
    data: {
      status: "PAID",
      verificationMethod: params.verificationMethod,
      transactionRef: params.transactionRef ?? undefined,
      senderIpa: params.senderIpa ?? undefined,
      reviewNote: params.reviewNote ?? undefined,
      paidAt: new Date(),
    },
  });

  const session = await prisma.paymentSession.findUnique({ where: { id: params.sessionId } });
  if (!session) {
    throw new Error("Payment session not found");
  }
  if (count > 0) await dispatchSessionWebhook(session.id, "payment.paid");
  return { session, changed: count > 0 };
}

/** Rejects a session unless it is already paid; `changed` is false in that case. */
export async function markSessionRejected(params: {
  sessionId: string;
  reviewNote?: string | null;
}) {
  const { count } = await prisma.paymentSession.updateMany({
    where: { id: params.sessionId, status: { not: "PAID" } },
    data: {
      status: "REJECTED",
      reviewNote: params.reviewNote ?? "Rejected by merchant",
    },
  });

  const session = await prisma.paymentSession.findUnique({ where: { id: params.sessionId } });
  if (!session) {
    throw new Error("Payment session not found");
  }
  if (count > 0) await dispatchSessionWebhook(session.id, "payment.rejected");
  return { session, changed: count > 0 };
}
