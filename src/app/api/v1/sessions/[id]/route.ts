import { NextResponse } from "next/server";
import { requireApiKey } from "@/lib/api-auth";
import { apiSession, gatewayUrl } from "@/lib/api-session";
import { prisma } from "@/lib/db";
import { HttpError, route } from "@/lib/http";
import { expireStaleSessions } from "@/lib/sessions";

export const GET = route<{ params: Promise<{ id: string }> }>(async (req, context) => {
  const apiKey = await requireApiKey(req);
  await expireStaleSessions();
  const { id } = await context.params;
  const session = await prisma.paymentSession.findFirst({ where: { id, apiKeyId: apiKey.id } });
  if (!session) throw new HttpError(404, "not_found", "Payment not found");
  return NextResponse.json(apiSession(session, gatewayUrl(req)));
});
