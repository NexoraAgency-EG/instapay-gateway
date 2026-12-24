import crypto from "node:crypto";
import type { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { egpToPiasters, pickUniqueSuffix } from "./money";
import { dispatchSessionWebhook, queueSessionWebhook } from "./webhooks";
import { getSettings } from "./merchants";
import { HttpError, badRequest } from "./http";
import { withLock } from "./lock";

const OPEN_STATUSES = ["PENDING", "UNDER_REVIEW"];
const SUFFIX_REUSE_DELAY_MS = 24 * 60 * 60 * 1000;

export interface CreateSessionInput {
  merchantId: string;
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
  payButtonId?: string | null;
  expiryMinutes?: number;
  idempotencyKey?: string;
  requestHash?: string;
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
  throw badRequest("InstaPay link must start with https:// or ipn.eg/");
}

export function normalizeReturnUrl(raw?: string | null): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  if (trimmed.length <= 2000 && /^https?:\/\//i.test(trimmed)) return trimmed;
  throw badRequest("Return addresses must start with https://");
}

export function createPaymentSession(input: CreateSessionInput) {
  return withLock(`amounts:${input.merchantId}`, async () => {
    const settings = await getSettings(input.merchantId);
    return prisma.$transaction(async (tx) => {
      // Writing first makes any other process wait here, so two orders never read the same free amounts.
      await tx.$executeRaw`UPDATE "Merchant" SET "id" = "id" WHERE "id" = ${input.merchantId}`;
      return createWithUniqueAmount(tx, settings, input);
    });
  });
}

async function createWithUniqueAmount(
  tx: Prisma.TransactionClient,
  settings: Awaited<ReturnType<typeof getSettings>>,
  input: CreateSessionInput
) {
  const { merchantId } = input;
  if (!settings.ipaAddress) {
    throw badRequest("Set your InstaPay address in Gateway Settings before creating payments");
  }
  const amountPiasters = egpToPiasters(input.amountEgp);
  if (amountPiasters <= 0) {
    throw badRequest("Amount must be greater than zero");
  }

  let uniqueSuffixPiasters = 0;
  if (settings.enableUniqueCents) {
    const now = new Date();
    const recent = await tx.paymentSession.findMany({
      where: {
        merchantId,
        payablePiasters: { gt: amountPiasters, lte: amountPiasters + 99 },
        OR: [
          { createdAt: { gt: new Date(now.getTime() - SUFFIX_REUSE_DELAY_MS) } },
          { status: { in: OPEN_STATUSES }, expiresAt: { gt: now } },
        ],
      },
      select: { payablePiasters: true, status: true, expiresAt: true },
    });
    const all = new Set(recent.map((s) => s.payablePiasters - amountPiasters));
    const open = new Set(
      recent
        .filter((s) => OPEN_STATUSES.includes(s.status) && s.expiresAt > now)
        .map((s) => s.payablePiasters - amountPiasters)
    );
    uniqueSuffixPiasters = pickUniqueSuffix(all.size < 99 ? all : open);
  }

  const payablePiasters = amountPiasters + uniqueSuffixPiasters;
  const expiryMins = input.expiryMinutes ?? settings.sessionExpiryMinutes;
  const expiresAt = new Date(Date.now() + expiryMins * 60 * 1000);
  const id = `${input.isPaymentLink ? "pl_" : "cs_"}${crypto.randomBytes(9).toString("hex")}`;

  return tx.paymentSession.create({
    data: {
      id,
      merchantId,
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
      successUrl: normalizeReturnUrl(input.successUrl),
      cancelUrl: normalizeReturnUrl(input.cancelUrl),
      metadata: input.metadata ? JSON.stringify(input.metadata) : null,
      apiKeyId: input.apiKeyId ?? null,
      payButtonId: input.payButtonId ?? null,
      idempotencyKey: input.idempotencyKey,
      requestHash: input.requestHash,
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
    select: { id: true, apiKeyId: true },
    take: 500,
  });

  let expired = 0;
  for (const { id, apiKeyId } of stale) {
    const { count } = await prisma.paymentSession.updateMany({
      where: { id, status: "PENDING" },
      data: { status: "EXPIRED" },
    });
    expired += count;
    if (count > 0 && apiKeyId) await queueSessionWebhook(id, "payment.expired");
  }
  return expired;
}

export async function markSessionPaid(params: {
  merchantId: string;
  sessionId: string;
  verificationMethod: "SMS_AUTO" | "APP_AUTO" | "RECEIPT_OCR" | "ADMIN_MANUAL" | "TELEGRAM";
  allowExpired?: boolean;
  transactionRef?: string | null;
  senderIpa?: string | null;
  reviewNote?: string | null;
}) {
  const isAutomatic = ["SMS_AUTO", "APP_AUTO", "RECEIPT_OCR"].includes(params.verificationMethod);
  const payable = params.allowExpired ? [...OPEN_STATUSES, "EXPIRED"] : OPEN_STATUSES;

  const { count } = await prisma.paymentSession.updateMany({
    where: {
      id: params.sessionId,
      merchantId: params.merchantId,
      status: isAutomatic ? { in: payable } : { not: "PAID" },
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

  const session = await prisma.paymentSession.findFirst({
    where: { id: params.sessionId, merchantId: params.merchantId },
  });
  if (!session) {
    throw new HttpError(404, "not_found", "Payment not found");
  }
  if (count > 0) await dispatchSessionWebhook(session.id, "payment.paid");
  return { session, changed: count > 0 };
}

export async function markSessionRejected(params: {
  merchantId: string;
  sessionId: string;
  reviewNote?: string | null;
}) {
  const { count } = await prisma.paymentSession.updateMany({
    where: { id: params.sessionId, merchantId: params.merchantId, status: { not: "PAID" } },
    data: {
      status: "REJECTED",
      reviewNote: params.reviewNote ?? "Rejected by merchant",
    },
  });

  const session = await prisma.paymentSession.findFirst({
    where: { id: params.sessionId, merchantId: params.merchantId },
  });
  if (!session) {
    throw new HttpError(404, "not_found", "Payment not found");
  }
  if (count > 0) await dispatchSessionWebhook(session.id, "payment.rejected");
  return { session, changed: count > 0 };
}
