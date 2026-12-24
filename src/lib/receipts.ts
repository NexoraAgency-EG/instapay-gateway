import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { badRequest } from "./http";

export const UPLOADS_DIR = path.join(
  process.env.DATA_DIR || path.join(process.cwd(), "data"),
  "uploads"
);
const MAX_RECEIPT_BYTES = 5 * 1024 * 1024;
const EXTENSIONS = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" } as const;

export type ReceiptType = keyof typeof EXTENSIONS;

export function detectImageType(buffer: Buffer): ReceiptType | null {
  if (buffer.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex"))) return "image/png";
  if (buffer.subarray(0, 3).equals(Buffer.from("ffd8ff", "hex"))) return "image/jpeg";
  const isWebp =
    buffer.toString("latin1", 0, 4) === "RIFF" && buffer.toString("latin1", 8, 12) === "WEBP";
  return isWebp ? "image/webp" : null;
}

export async function readReceiptImage(file: File) {
  if (file.size > MAX_RECEIPT_BYTES) throw badRequest("Receipt image must be under 5MB");
  const buffer = Buffer.from(await file.arrayBuffer());
  const type = detectImageType(buffer);
  if (!type) throw badRequest("Only PNG, JPG, or WEBP receipts are allowed");
  return { buffer, type };
}

export async function saveReceipt(sessionId: string, buffer: Buffer, type: ReceiptType) {
  const name = `${sessionId}_${crypto.randomBytes(4).toString("hex")}.${EXTENSIONS[type]}`;
  await fs.mkdir(UPLOADS_DIR, { recursive: true });
  await fs.writeFile(path.join(UPLOADS_DIR, name), buffer);
  return name;
}

export async function deleteReceipt(name: string) {
  await fs.rm(path.join(UPLOADS_DIR, path.basename(name)), { force: true });
}
