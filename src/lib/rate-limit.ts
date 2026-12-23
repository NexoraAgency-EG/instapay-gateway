import type { NextRequest } from "next/server";

const MAX_KEYS = 20_000;
const hits = new Map<string, { times: number[]; windowMs: number }>();

export function clientAddress(req: NextRequest): string {
  return req.headers.get("x-forwarded-for")?.split(",").pop()?.trim() || "local";
}

export function isLimited(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const recent = (hits.get(key)?.times ?? []).filter((t) => now - t < windowMs);
  const limited = recent.length >= max;
  if (!limited) recent.push(now);
  hits.delete(key);
  hits.set(key, { times: recent, windowMs });
  if (hits.size > MAX_KEYS) makeRoom(now);
  return limited;
}

export function isRateLimited(req: NextRequest, scope: string, max: number, windowMs: number) {
  return isLimited(`${scope}:${clientAddress(req)}`, max, windowMs);
}

function makeRoom(now: number) {
  for (const [key, { times, windowMs }] of hits) {
    if (now - (times.at(-1) ?? 0) >= windowMs) hits.delete(key);
  }
  for (const key of hits.keys()) {
    if (hits.size <= MAX_KEYS * 0.9) break;
    hits.delete(key);
  }
}
