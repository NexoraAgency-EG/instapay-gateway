import crypto from "node:crypto";
import type { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { piastersToEgp } from "./money";
import { postWebhook } from "./outbound";

export type WebhookEventType =
  | "payment.paid"
  | "payment.under_review"
  | "payment.rejected"
  | "payment.expired"
  | "payment.cancelled";

export function signWebhookPayload(
  payloadString: string,
  secret: string,
  timestampSeconds = Math.floor(Date.now() / 1000)
): string {
  const signedContent = `${timestampSeconds}.${payloadString}`;
  const hmac = crypto.createHmac("sha256", secret).update(signedContent).digest("hex");
  return `t=${timestampSeconds},v1=${hmac}`;
}

export function verifyWebhookSignature(
  payloadString: string,
  signatureHeader: string,
  secret: string,
  toleranceSeconds = 300
): boolean {
  const parts = Object.fromEntries(
    signatureHeader.split(",").map((kv) => {
      const idx = kv.indexOf("=");
      return idx > 0 ? [kv.slice(0, idx).trim(), kv.slice(idx + 1).trim()] : ["", ""];
    })
  );
  const ts = Number(parts.t);
  const v1 = parts.v1;
  if (!Number.isFinite(ts) || !v1) return false;
  if (Math.abs(Math.floor(Date.now() / 1000) - ts) > toleranceSeconds) return false;

  const expected = crypto
    .createHmac("sha256", secret)
    .update(`${ts}.${payloadString}`)
    .digest("hex");

  const a = Buffer.from(v1);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

async function buildDelivery(sessionId: string, event: WebhookEventType) {
  const session = await prisma.paymentSession.findUnique({
    where: { id: sessionId },
    include: { apiKey: true },
  });
  if (!session?.apiKey?.webhookUrl) return null;
  const payload = JSON.stringify({
    id: `evt_${crypto.randomBytes(12).toString("hex")}`,
    type: event,
    createdAt: new Date().toISOString(),
    data: {
      sessionId: session.id,
      orderRef: session.orderRef,
      title: session.title,
      status: session.status,
      amount: piastersToEgp(session.amountPiasters),
      payableAmount: piastersToEgp(session.payablePiasters),
      currency: session.currency,
      verificationMethod: session.verificationMethod,
      senderIpa: session.senderIpa,
      transactionRef: session.transactionRef,
      paidAt: session.paidAt?.toISOString() ?? null,
      metadata: session.metadata ? safeJsonParse(session.metadata) : null,
    },
  });
  const { webhookUrl: targetUrl, webhookSecret: secret } = session.apiKey;
  return { sessionId, event, targetUrl: targetUrl as string, payload, secret };
}

export async function dispatchSessionWebhook(sessionId: string, event: WebhookEventType) {
  const delivery = await buildDelivery(sessionId, event);
  if (!delivery) return;
  const { secret, ...record } = delivery;
  const result = await sendWebhook(record.targetUrl, event, record.payload, secret);
  await prisma.webhookDelivery.create({
    data: { ...record, ...result, nextAttemptAt: result.delivered ? null : nextAttempt(1) },
  });
}

export async function queueSessionWebhook(sessionId: string, event: WebhookEventType) {
  const delivery = await buildDelivery(sessionId, event);
  if (!delivery) return;
  const { secret, ...record } = delivery;
  await prisma.webhookDelivery.create({
    data: {
      ...record,
      signature: signWebhookPayload(record.payload, secret),
      attempts: 0,
      nextAttemptAt: new Date(),
    },
  });
}

const RETRY_DELAYS_MINUTES = [1, 5, 30, 120, 360];

function nextAttempt(attemptsMade: number): Date | null {
  const minutes = RETRY_DELAYS_MINUTES[attemptsMade - 1];
  return minutes === undefined ? null : new Date(Date.now() + minutes * 60_000);
}

type DeliveryWithKey = Prisma.WebhookDeliveryGetPayload<{
  include: { session: { include: { apiKey: true } } };
}>;

async function sendAgain(delivery: DeliveryWithKey) {
  const { apiKey } = delivery.session;
  if (!apiKey?.webhookUrl) return null;
  const result = await sendWebhook(
    apiKey.webhookUrl,
    delivery.event,
    delivery.payload,
    apiKey.webhookSecret
  );
  const attempts = delivery.attempts + 1;
  return prisma.webhookDelivery.update({
    where: { id: delivery.id },
    data: {
      ...result,
      targetUrl: apiKey.webhookUrl,
      attempts,
      nextAttemptAt: result.delivered ? null : nextAttempt(attempts),
    },
  });
}

export async function retryDueWebhooks(): Promise<number> {
  const due = await prisma.webhookDelivery.findMany({
    where: { nextAttemptAt: { lte: new Date() } },
    include: { session: { include: { apiKey: true } } },
    orderBy: { nextAttemptAt: "asc" },
    take: 20,
  });
  await Promise.all(
    due.map(async (delivery) => {
      const { count } = await prisma.webhookDelivery.updateMany({
        where: { id: delivery.id, nextAttemptAt: delivery.nextAttemptAt },
        data: { nextAttemptAt: null },
      });
      if (count > 0) await sendAgain(delivery);
    })
  );
  return due.length;
}

export async function resendWebhook(merchantId: string, id: string) {
  const delivery = await prisma.webhookDelivery.findFirst({
    where: { id, session: { merchantId } },
    include: { session: { include: { apiKey: true } } },
  });
  return delivery && sendAgain(delivery);
}

export function sendTestWebhook(url: string, secret: string) {
  const payload = JSON.stringify({
    id: `evt_${crypto.randomBytes(12).toString("hex")}`,
    type: "webhook.test",
    createdAt: new Date().toISOString(),
    data: { message: "Test from your InstaPay gateway" },
  });
  return sendWebhook(url, "webhook.test", payload, secret);
}

async function sendWebhook(url: string, event: string, payload: string, secret: string) {
  const signature = signWebhookPayload(payload, secret);
  try {
    const res = await postWebhook(
      url,
      {
        "Content-Type": "application/json",
        "User-Agent": "InstaPay-Open-Gateway/1.0",
        "X-InstaPay-Event": event,
        "X-InstaPay-Signature": signature,
      },
      payload
    );
    const delivered = res.status >= 200 && res.status < 300;
    return { signature, statusCode: res.status, responseBody: res.body, delivered };
  } catch (err) {
    const responseBody = err instanceof Error ? err.message : "Network error";
    return { signature, statusCode: null, responseBody, delivered: false };
  }
}

function safeJsonParse(input: string): unknown {
  try {
    return JSON.parse(input);
  } catch {
    return input;
  }
}
