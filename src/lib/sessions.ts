import crypto from "node:crypto";
import { prisma } from "./db";
import { egpToPiasters, pickUniqueSuffix } from "./money";
import { dispatchSessionWebhook } from "./webhooks";

export async function getOrCreateSettings() {
  return prisma.gatewaySettings.upsert({
    where: { id: "default" },
    update: {},
    create: {
      id: "default",
      merchantName: process.env.DEFAULT_MERCHANT_NAME || "NileCraft Store",
      ipaAddress: process.env.DEFAULT_IPA_ADDRESS || "nilecraft@instapay",
    },
  });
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

export async function markSessionPaid(params: {
  sessionId: string;
  verificationMethod: "SMS_AUTO" | "RECEIPT_OCR" | "ADMIN_MANUAL" | "TELEGRAM";
  transactionRef?: string | null;
  senderIpa?: string | null;
  reviewNote?: string | null;
}) {
  const existing = await prisma.paymentSession.findUnique({
    where: { id: params.sessionId },
  });
  if (!existing) {
    throw new Error("Payment session not found");
  }
  if (existing.status === "PAID") {
    return existing;
  }

  const updated = await prisma.paymentSession.update({
    where: { id: params.sessionId },
    data: {
      status: "PAID",
      verificationMethod: params.verificationMethod,
      transactionRef: params.transactionRef ?? existing.transactionRef,
      senderIpa: params.senderIpa ?? existing.senderIpa,
      reviewNote: params.reviewNote ?? existing.reviewNote,
      paidAt: new Date(),
    },
  });

  await dispatchSessionWebhook(updated.id, "payment.paid");
  return updated;
}

export async function markSessionRejected(params: {
  sessionId: string;
  reviewNote?: string | null;
}) {
  const updated = await prisma.paymentSession.update({
    where: { id: params.sessionId },
    data: {
      status: "REJECTED",
      reviewNote: params.reviewNote ?? "Rejected by merchant",
    },
  });

  await dispatchSessionWebhook(updated.id, "payment.rejected");
  return updated;
}
