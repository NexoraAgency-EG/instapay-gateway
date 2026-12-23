import type { NextRequest } from "next/server";
import { prisma } from "./db";
import { sha256 } from "./hash";
import { HttpError, tooMany } from "./http";
import { isLimited, isRateLimited } from "./rate-limit";

const MINUTE = 60_000;
export const API_REQUESTS_PER_MINUTE = 120;

export async function requireApiKey(req: NextRequest) {
  const header = req.headers.get("authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  const apiKey = token
    ? await prisma.apiKey.findUnique({
        where: { keyHash: sha256(token) },
        include: { merchant: true },
      })
    : null;
  if (!apiKey?.isActive || apiKey.merchant.status !== "ACTIVE") {
    if (isRateLimited(req, "bad-key", 30, MINUTE)) throw tooMany();
    throw new HttpError(401, "unauthorized", "Missing, wrong or disabled API key");
  }
  if (isLimited(`api:${apiKey.id}`, API_REQUESTS_PER_MINUTE, MINUTE)) throw tooMany();
  if (Date.now() - (apiKey.lastUsedAt?.getTime() ?? 0) > MINUTE) {
    await prisma.apiKey.update({ where: { id: apiKey.id }, data: { lastUsedAt: new Date() } });
  }
  return apiKey;
}
