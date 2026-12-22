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

  const payloadString = JSON.stringify(payloadObj);
  const signature = signWebhookPayload(payloadString, session.apiKey.webhookSecret);

  let statusCode: number | null = null;
  let responseBody: string | null = null;
  let delivered = false;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(targetUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "InstaPay-Open-Gateway/1.0",
        "X-InstaPay-Event": event,
        "X-InstaPay-Signature": signature,
      },
      body: payloadString,
      signal: controller.signal,
    });
    clearTimeout(timer);
    statusCode = res.status;
    responseBody = (await res.text()).slice(0, 1000);
    delivered = res.ok;
  } catch (err) {
    responseBody = err instanceof Error ? err.message : "Network error";
  }

  await prisma.webhookDelivery.create({
    data: {
      sessionId: session.id,
      event,
      targetUrl,
      payload: payloadString,
      signature,
      statusCode,
      responseBody,
      delivered,
    },
  });
}

function safeJsonParse(input: string): unknown {
  try {
    return JSON.parse(input);
  } catch {
    return input;
  }
}
