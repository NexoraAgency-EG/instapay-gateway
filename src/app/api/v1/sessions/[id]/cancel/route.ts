import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { sha256 } from "@/lib/auth";
import { dispatchSessionWebhook } from "@/lib/webhooks";

export async function POST(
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

  const { id } = await context.params;
  const session = await prisma.paymentSession.findFirst({
    where: { id, apiKeyId: apiKey.id },
  });
  if (!session) {
    return NextResponse.json({ error: "Session not found" }, { status: 404 });
  }
  if (session.status === "PAID") {
    return NextResponse.json({ error: "Cannot cancel a paid session" }, { status: 400 });
  }

  const updated = await prisma.paymentSession.update({
    where: { id },
    data: { status: "CANCELLED" },
  });
  await dispatchSessionWebhook(updated.id, "payment.cancelled");

  return NextResponse.json({ id: updated.id, status: updated.status });
}
