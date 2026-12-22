import crypto from "node:crypto";

/**
 * Values that were published in this repository. Anyone can read them, so they
 * must never protect a real deployment.
 */
export const PUBLISHED_SMS_SECRET = "dev-sms-webhook-secret";

const PUBLISHED_ADMIN_PASSWORDS = new Set(["admin1234", "change-me-strong-password"]);
const PUBLISHED_SESSION_SECRETS = new Set([
  "local-dev-secret-change-in-production-32bytes",
  "replace-with-random-64-char-hex-string",
  "change-this-to-a-long-random-secret",
]);

export const MIN_SMS_SECRET_LENGTH = 16;

/** Constant-time string comparison that is safe for any input length or encoding. */
export function safeEqual(a: string, b: string): boolean {
  const hash = (v: string) => crypto.createHash("sha256").update(v).digest();
  return crypto.timingSafeEqual(hash(a), hash(b));
}

export function generateSmsWebhookSecret(): string {
  return `sms_${crypto.randomBytes(24).toString("hex")}`;
}

/**
 * Secret Telegram echoes back in `X-Telegram-Bot-Api-Secret-Token`. Derived from
 * the bot token so it needs no storage and changes whenever the token does.
 */
export function telegramWebhookSecret(botToken: string): string {
  return crypto.createHmac("sha256", botToken).update("ipg-telegram-webhook-v1").digest("hex");
}

/**
 * Explains why admin access must stay locked, or null when it is configured
 * safely. Published defaults are tolerated only outside production.
 */
export function getAdminConfigError(): string | null {
  if (process.env.NODE_ENV !== "production") return null;
  const password = process.env.ADMIN_PASSWORD || "";
  const secret = process.env.SESSION_SECRET || "";
  if (!password || PUBLISHED_ADMIN_PASSWORDS.has(password)) {
    return "Set ADMIN_PASSWORD to your own strong password, then restart the gateway.";
  }
  if (secret.length < 32 || PUBLISHED_SESSION_SECRETS.has(secret)) {
    return "Set SESSION_SECRET to a random value of at least 32 characters, then restart the gateway.";
  }
  return null;
}
