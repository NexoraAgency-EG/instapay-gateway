import { NextRequest, NextResponse } from "next/server";
import { isRateLimited } from "./rate-limit";

const MINUTE = 60_000;
const REQUESTS_PER_MINUTE = 1200;
const MAX_JSON_BYTES = 64 * 1024;

export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string
  ) {
    super(message);
  }
}

export const badRequest = (message: string) => new HttpError(400, "invalid_request", message);
export const tooMany = (message = "Too many requests. Wait a minute.") =>
  new HttpError(429, "rate_limited", message);

type Handler<C> = (req: NextRequest, context: C) => Promise<Response>;

export function route<C = unknown>(handler: Handler<C>): Handler<C> {
  return async (req, context) => {
    try {
      if (isRateLimited(req, "all", REQUESTS_PER_MINUTE, MINUTE)) throw tooMany();
      return await handler(req, context);
    } catch (err) {
      if (err instanceof HttpError) {
        return NextResponse.json(
          { error: err.message, code: err.code },
          { status: err.status, headers: err.status === 429 ? { "Retry-After": "60" } : undefined }
        );
      }
      console.error(`[api] ${req.method} ${req.nextUrl.pathname}:`, err);
      return NextResponse.json(
        { error: "Something went wrong. Try again.", code: "server_error" },
        { status: 500 }
      );
    }
  };
}

export async function readBody(req: NextRequest, maxBytes: number): Promise<Uint8Array> {
  const tooLarge = () => new HttpError(413, "too_large", "Request is too large");
  if (Number(req.headers.get("content-length") ?? 0) > maxBytes) throw tooLarge();
  const reader = req.body?.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      throw tooLarge();
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

export async function readJson<T = Record<string, unknown>>(req: NextRequest): Promise<Partial<T>> {
  const body = await readBody(req, MAX_JSON_BYTES);
  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder().decode(body) || "{}");
  } catch {
    throw badRequest("Request body is not valid JSON");
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw badRequest("Request body must be a JSON object");
  }
  return parsed as Partial<T>;
}

export function textField(body: Record<string, unknown>, name: string, max: number) {
  const value = body[name];
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "string") throw badRequest(`Field '${name}' must be text`);
  if (value.trim().length > max) {
    throw badRequest(`Field '${name}' must be at most ${max} characters`);
  }
  return value.trim() || undefined;
}
