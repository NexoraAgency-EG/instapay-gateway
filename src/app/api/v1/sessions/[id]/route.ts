import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { sha256 } from "@/lib/auth";
import { piastersToEgp } from "@/lib/money";
import { expireStaleSessions } from "@/lib/sessions";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const authHeader = req.headers.get("authorization") || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!token) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const apiKey = await prisma.apiKey.findUnique({ where: { keyHash: sha256(token) } });
  if (!apiKey || !apiKey.isActive) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await expireStaleSessions();
  const { id } = await context.params;
  const session = await prisma.paymentSession.findFirst({
    where: { id, apiKeyId: apiKey.id },
  });

  if (!session) {
    return NextResponse.json({ error: "Session not found" }, { status: 404 });
  }

  return NextResponse.json({
    id: session.id,
    orderRef: session.orderRef,
    title: session.title,
    status: session.status,
    amount: piastersToEgp(session.amountPiasters),
    payableAmount: piastersToEgp(session.payablePiasters),
    currency: session.currency,
    verificationMethod: session.verificationMethod,
    senderIpa: session.senderIpa,
    transactionRef: session.transactionRef,
    paidAt: session.paidAt?.toISOString() ?? null,
    expiresAt: session.expiresAt.toISOString(),
    createdAt: session.createdAt.toISOString(),
  });
}
