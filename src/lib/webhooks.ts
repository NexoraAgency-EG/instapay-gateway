import crypto from "node:crypto";
import { prisma } from "./db";
import { piastersToEgp } from "./money";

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

export async function dispatchSessionWebhook(
  sessionId: string,
  event: WebhookEventType
): Promise<void> {
  const session = await prisma.paymentSession.findUnique({
    where: { id: sessionId },
    include: { apiKey: true },
  });

  if (!session || !session.apiKey?.webhookUrl) {
    return;
  }

  const targetUrl = session.apiKey.webhookUrl;
  const payloadObj = {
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
  };

  const payload = JSON.stringify(payloadObj);
  const result = await sendWebhook(targetUrl, event, payload, session.apiKey.webhookSecret);
  await prisma.webhookDelivery.create({
    data: {
      sessionId: session.id,
      event,
      targetUrl,
      payload,
      ...result,
      nextAttemptAt: result.delivered ? null : nextAttempt(1),
    },
  });
}

/** Waits after the 1st, 2nd, ... failed attempt. About nine hours in total. */
const RETRY_DELAYS_MINUTES = [1, 5, 30, 120, 360];

function nextAttempt(attemptsMade: number): Date | null {
  const minutes = RETRY_DELAYS_MINUTES[attemptsMade - 1];
  return minutes === undefined ? null : new Date(Date.now() + minutes * 60_000);
}

/**
 * Sends failed webhooks again. The payload, and so the event id, stays the same,
 * which lets the receiver ignore an event it already handled.
 */
export async function retryDueWebhooks(): Promise<number> {
  const due = await prisma.webhookDelivery.findMany({
    where: { nextAttemptAt: { lte: new Date() } },
    include: { session: { include: { apiKey: true } } },
    orderBy: { nextAttemptAt: "asc" },
    take: 20,
  });

  await Promise.all(
    due.map(async (delivery) => {
      // Claim it first so two servers never send the same retry.
      const { count } = await prisma.webhookDelivery.updateMany({
        where: { id: delivery.id, nextAttemptAt: delivery.nextAttemptAt },
        data: { nextAttemptAt: null },
      });
      const apiKey = delivery.session.apiKey;
      if (count === 0 || !apiKey?.webhookUrl) return;

      // The merchant may have corrected the address since the first attempt.
      const result = await sendWebhook(
        apiKey.webhookUrl,
        delivery.event,
        delivery.payload,
        apiKey.webhookSecret
      );
      const attempts = delivery.attempts + 1;
      await prisma.webhookDelivery.update({
        where: { id: delivery.id },
        data: {
          ...result,
          targetUrl: apiKey.webhookUrl,
          attempts,
          nextAttemptAt: result.delivered ? null : nextAttempt(attempts),
        },
      });
    })
  );
  return due.length;
}

async function sendWebhook(url: string, event: string, payload: string, secret: string) {
  const signature = signWebhookPayload(payload, secret);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "InstaPay-Open-Gateway/1.0",
        "X-InstaPay-Event": event,
        "X-InstaPay-Signature": signature,
      },
      body: payload,
      // Following a redirect would turn this into an empty GET that looks delivered.
      redirect: "manual",
      signal: AbortSignal.timeout(8000),
    });
    const responseBody = (await res.text()).slice(0, 1000);
    return { signature, statusCode: res.status, responseBody, delivered: res.ok };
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
