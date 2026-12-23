import crypto from "node:crypto";
import type { NextRequest } from "next/server";
import { sha256 } from "./hash";
import { parseSenderList } from "./auto-approve";
import { prisma } from "./db";
import { localize } from "./messages";
import { notifyMerchant } from "./merchants";

const PAIRING_TTL_MS = 10 * 60 * 1000;
export const OFFLINE_AFTER_MS = 45 * 60 * 1000;

const text = (value: unknown, max: number) =>
  typeof value === "string" ? value.trim().slice(0, max) : "";

export async function createPairingCode(
  merchantId: string
): Promise<{ code: string; expiresAt: Date }> {
  const code = crypto.randomBytes(16).toString("hex");
  const expiresAt = new Date(Date.now() + PAIRING_TTL_MS);
  await prisma.devicePairing.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  await prisma.devicePairing.create({ data: { merchantId, codeHash: sha256(code), expiresAt } });
  return { code, expiresAt };
}

export async function pairDevice(body: Record<string, unknown>) {
  const code = text(body.code, 100);
  if (!code) return null;
  const { count } = await prisma.devicePairing.updateMany({
    where: { codeHash: sha256(code), usedAt: null, expiresAt: { gt: new Date() } },
    data: { usedAt: new Date() },
  });
  if (count === 0) return null;
  const { merchantId } = await prisma.devicePairing.findUniqueOrThrow({
    where: { codeHash: sha256(code) },
  });

  const token = `ipd_${crypto.randomBytes(32).toString("hex")}`;
  const device = await prisma.device.create({
    data: {
      merchantId,
      name: text(body.name, 60) || "Android phone",
      tokenHash: sha256(token),
      appVersion: text(body.appVersion, 20) || null,
    },
  });
  return { token, deviceId: device.id, merchantId };
}

export async function authenticateDevice(req: NextRequest) {
  const header = req.headers.get("authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token) return null;
  const device = await prisma.device.findUnique({
    where: { tokenHash: sha256(token) },
    include: { merchant: true },
  });
  return device?.isActive ? device : null;
}

export async function recordHeartbeat(deviceId: string, body: Record<string, unknown>) {
  const list = (value: unknown) =>
    Array.isArray(value)
      ? parseSenderList(value.filter((v) => typeof v === "string").join("\n"), 100).join(", ")
      : undefined;
  const count = (value: unknown, max: number) =>
    typeof value === "number" && Number.isFinite(value)
      ? Math.min(max, Math.max(0, Math.round(value)))
      : undefined;

  const before = await prisma.device.findUniqueOrThrow({ where: { id: deviceId } });
  const device = await prisma.device.update({
    where: { id: deviceId },
    data: {
      lastSeenAt: new Date(),
      offlineAlertedAt: null,
      smsSenders: list(body.smsSenders),
      appPackages: list(body.appPackages),
      appVersion: text(body.appVersion, 20) || undefined,
      batteryPercent: count(body.batteryPercent, 100),
      queuedMessages: count(body.queuedMessages, 100_000),
      problem: body.problem === undefined ? undefined : text(body.problem, 200) || null,
    },
  });

  if (before.offlineAlertedAt) await notifyMerchant(device.merchantId, `✅ ${device.name} رجع يتصل.`);
  if (device.problem && device.problem !== before.problem) {
    await notifyMerchant(device.merchantId, `⚠️ ${device.name}: ${localize(device.problem, "ar")}`);
  }
  return device;
}

export async function alertOfflineDevices(): Promise<number> {
  const silent = await prisma.device.findMany({
    where: {
      isActive: true,
      merchant: { status: "ACTIVE" },
      offlineAlertedAt: null,
      lastSeenAt: { lt: new Date(Date.now() - OFFLINE_AFTER_MS) },
    },
  });
  for (const device of silent) {
    const { count } = await prisma.device.updateMany({
      where: { id: device.id, offlineAlertedAt: null },
      data: { offlineAlertedAt: new Date() },
    });
    if (count === 0) continue;
    const minutes = Math.round((Date.now() - device.lastSeenAt.getTime()) / 60_000);
    await notifyMerchant(
      device.merchantId,
      `⚠️ ${device.name} فاصل من ${minutes} دقيقة، والمدفوعات مش بتتأكد لوحدها.\nاتأكد إن الموبايل مفتوح ومشحون ومتصل بالإنترنت.`
    );
  }
  return silent.length;
}
