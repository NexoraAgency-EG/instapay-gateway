import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { prisma } from "./db";
import { DEFAULT_MERCHANT_ID } from "./mode";
import { PUBLISHED_SMS_SECRET, generateSmsWebhookSecret } from "./secrets";
import { sendTelegramText } from "./telegram";

export const MIN_PASSWORD_LENGTH = 10;
const BCRYPT_ROUNDS = 12;
const MAX_PASSWORD_BYTES = 72;

export function passwordProblem(password: unknown): string | null {
  if (typeof password !== "string" || password.length < MIN_PASSWORD_LENGTH) {
    return `Password must be at least ${MIN_PASSWORD_LENGTH} characters`;
  }
  return Buffer.byteLength(password) > MAX_PASSWORD_BYTES ? "Password is too long" : null;
}

export const hashPassword = (password: string) => bcrypt.hash(password, BCRYPT_ROUNDS);

export const normalizeEmail = (value: unknown): string | null => {
  const email = typeof value === "string" ? value.trim().toLowerCase() : "";
  return email.length <= 200 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
};

export function generatePassword(): string {
  return crypto.randomBytes(12).toString("base64url");
}

export interface NewMerchant {
  id?: string;
  name: string;
  status: "PENDING" | "ACTIVE";
  contactName?: string | null;
  phone?: string | null;
  about?: string | null;
  ipaAddress?: string;
  login?: { email: string; password: string };
}

export async function createMerchant(input: NewMerchant) {
  const passwordHash = input.login ? await hashPassword(input.login.password) : "";
  return prisma.merchant.create({
    data: {
      id: input.id,
      name: input.name,
      status: input.status,
      approvedAt: input.status === "ACTIVE" ? new Date() : null,
      contactName: input.contactName || null,
      phone: input.phone || null,
      about: input.about || null,
      settings: {
        create: {
          merchantName: input.name,
          ipaAddress: input.ipaAddress ?? "",
          smsWebhookSecret: generateSmsWebhookSecret(),
        },
      },
      users: input.login ? { create: { email: input.login.email, passwordHash } } : undefined,
    },
  });
}

export async function ensureDefaultMerchant(): Promise<void> {
  const existing = await prisma.merchant.findUnique({ where: { id: DEFAULT_MERCHANT_ID } });
  if (existing) return;
  try {
    await createMerchant({
      id: DEFAULT_MERCHANT_ID,
      name: process.env.DEFAULT_MERCHANT_NAME || "My Store",
      ipaAddress: process.env.DEFAULT_IPA_ADDRESS || "",
      status: "ACTIVE",
    });
  } catch (err) {
    if ((err as { code?: string }).code !== "P2002") throw err;
  }
}

export async function getSettings(merchantId: string) {
  const settings = await prisma.gatewaySettings.findUnique({ where: { id: merchantId } });
  if (!settings) {
    const merchant = await prisma.merchant.findUniqueOrThrow({ where: { id: merchantId } });
    return prisma.gatewaySettings.create({
      data: {
        id: merchantId,
        merchantName: merchant.name,
        smsWebhookSecret: generateSmsWebhookSecret(),
      },
    });
  }
  if (settings.smsWebhookSecret !== PUBLISHED_SMS_SECRET) return settings;

  await prisma.gatewaySettings.updateMany({
    where: { id: merchantId, smsWebhookSecret: PUBLISHED_SMS_SECRET },
    data: { smsWebhookSecret: generateSmsWebhookSecret() },
  });
  return prisma.gatewaySettings.findUniqueOrThrow({ where: { id: merchantId } });
}

export async function getActiveSettings(merchantId: string) {
  const merchant = await prisma.merchant.findUnique({ where: { id: merchantId } });
  return merchant?.status === "ACTIVE" ? getSettings(merchantId) : null;
}

export async function merchantNameForPayment(sessionId: string): Promise<string | null> {
  const session = await prisma.paymentSession.findUnique({ where: { id: sessionId }, select: { merchantId: true } });
  const settings = session && (await getActiveSettings(session.merchantId));
  return settings ? settings.merchantName : null;
}

export async function notifyMerchant(merchantId: string, message: string): Promise<void> {
  const settings = await getSettings(merchantId);
  if (!settings.telegramBotToken || !settings.telegramChatId) return;
  await sendTelegramText(settings.telegramBotToken, settings.telegramChatId, message);
}

export async function notifyOperator(message: string): Promise<void> {
  const { OPERATOR_TELEGRAM_BOT_TOKEN: token, OPERATOR_TELEGRAM_CHAT_ID: chat } = process.env;
  if (token && chat) await sendTelegramText(token, chat, message);
}
