import type { NextRequest } from "next/server";

const hits = new Map<string, number[]>();

/**
 * Simple in-memory limit per client address. It slows down abuse of public
 * endpoints on a single server; it is not a replacement for a proxy's limits.
 */
export function isRateLimited(req: NextRequest, scope: string, max: number, windowMs: number) {
  const address = req.headers.get("x-forwarded-for")?.split(",").pop()?.trim() || "local";
  const key = `${scope}:${address}`;
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= max) {
    hits.set(key, recent);
    return true;
  }
  recent.push(now);
  if (hits.size > 10_000) hits.clear();
  hits.set(key, recent);
  return false;
}
