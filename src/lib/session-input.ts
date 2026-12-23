import { badRequest, textField } from "./http";
import type { CreateSessionInput } from "./sessions";

export const MAX_AMOUNT_EGP = 1_000_000;
const MAX_METADATA_CHARS = 4000;

export type SessionFields = Omit<
  CreateSessionInput,
  "merchantId" | "apiKeyId" | "payButtonId" | "isPaymentLink"
>;

const shortened = (body: Record<string, unknown>, name: string, max: number) =>
  textField(body, name, Infinity)?.slice(0, max);

export function parseSessionFields(body: Record<string, unknown>): SessionFields {
  const { amount, expiryMinutes, metadata } = body;
  if (typeof amount !== "number" || !(amount >= 0.01 && amount <= MAX_AMOUNT_EGP)) {
    throw badRequest(`Field 'amount' must be a number from 0.01 to ${MAX_AMOUNT_EGP} (EGP)`);
  }
  const title = textField(body, "title", 200);
  if (!title) throw badRequest("Field 'title' is required");
  if (
    expiryMinutes !== undefined &&
    !(Number.isInteger(expiryMinutes) && Number(expiryMinutes) >= 5 && Number(expiryMinutes) <= 1440)
  ) {
    throw badRequest("Field 'expiryMinutes' must be a whole number from 5 to 1440");
  }
  if (metadata !== undefined && metadata !== null) {
    if (typeof metadata !== "object" || Array.isArray(metadata)) {
      throw badRequest("Field 'metadata' must be an object");
    }
    if (JSON.stringify(metadata).length > MAX_METADATA_CHARS) {
      throw badRequest(`Field 'metadata' must be at most ${MAX_METADATA_CHARS} characters`);
    }
  }
  return {
    amountEgp: amount,
    title,
    description: textField(body, "description", 1000),
    instapayLink: textField(body, "instapayLink", 500),
    orderRef: textField(body, "orderRef", 100),
    customerName: shortened(body, "customerName", 100),
    customerEmail: shortened(body, "customerEmail", 200),
    customerPhone: shortened(body, "customerPhone", 30),
    successUrl: textField(body, "successUrl", 2000),
    cancelUrl: textField(body, "cancelUrl", 2000),
    metadata: (metadata as Record<string, unknown> | null) ?? undefined,
    expiryMinutes: expiryMinutes as number | undefined,
  };
}
