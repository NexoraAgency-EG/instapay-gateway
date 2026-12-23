import { NextResponse } from "next/server";
import { requireApiKey } from "@/lib/api-auth";
import { SESSION_STATUSES, apiSession, gatewayUrl } from "@/lib/api-session";
import { prisma } from "@/lib/db";
import { sha256 } from "@/lib/hash";
import { HttpError, badRequest, readJson, route } from "@/lib/http";
import { withLock } from "@/lib/lock";
import { parseSessionFields } from "@/lib/session-input";
import { createPaymentSession, expireStaleSessions } from "@/lib/sessions";

export const POST = route(async (req) => {
  const apiKey = await requireApiKey(req);
  const body = await readJson(req);
  const fields = parseSessionFields(body);
  const idempotencyKey = req.headers.get("idempotency-key")?.trim() || null;
  if (idempotencyKey && !/^[\x21-\x7e]{1,100}$/.test(idempotencyKey)) {
    throw badRequest("Header 'Idempotency-Key' must be 1 to 100 letters, digits or symbols");
  }

  await expireStaleSessions();
  const create = async () => {
    const requestHash = sha256(JSON.stringify(fields));
    if (idempotencyKey) {
      const existing = await prisma.paymentSession.findUnique({
        where: { apiKeyId_idempotencyKey: { apiKeyId: apiKey.id, idempotencyKey } },
      });
      if (existing && existing.requestHash !== requestHash) {
        throw new HttpError(
          409,
          "idempotency_conflict",
          "This Idempotency-Key was already used with different details"
        );
      }
      if (existing) return { session: existing, replayed: true };
    }
    const session = await createPaymentSession({
      ...fields,
      merchantId: apiKey.merchantId,
      apiKeyId: apiKey.id,
      ...(idempotencyKey ? { idempotencyKey, requestHash } : {}),
    });
    return { session, replayed: false };
  };

  const { session, replayed } = idempotencyKey
    ? await withLock(`idempotency:${apiKey.id}:${idempotencyKey}`, create)
    : await create();
  return NextResponse.json(apiSession(session, gatewayUrl(req)), {
    status: replayed ? 200 : 201,
    headers: replayed ? { "Idempotent-Replayed": "true" } : undefined,
  });
});

export const GET = route(async (req) => {
  const apiKey = await requireApiKey(req);
  const query = req.nextUrl.searchParams;
  const status = query.get("status") || undefined;
  if (status && !SESSION_STATUSES.includes(status)) {
    throw badRequest(`Query 'status' must be one of ${SESSION_STATUSES.join(", ")}`);
  }
  const limit = Number(query.get("limit") ?? 50);
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw badRequest("Query 'limit' must be a whole number from 1 to 100");
  }
  const cursor = query.get("cursor") || undefined;
  if (
    cursor &&
    !(await prisma.paymentSession.findFirst({ where: { id: cursor, apiKeyId: apiKey.id } }))
  ) {
    throw badRequest("Query 'cursor' is not a payment of this API key");
  }

  await expireStaleSessions();
  const rows = await prisma.paymentSession.findMany({
    where: { apiKeyId: apiKey.id, status, orderRef: query.get("orderRef") || undefined },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
  });
  const page = rows.slice(0, limit);
  return NextResponse.json({
    data: page.map((s) => apiSession(s, gatewayUrl(req))),
    nextCursor: rows.length > limit ? page[page.length - 1].id : null,
  });
});
