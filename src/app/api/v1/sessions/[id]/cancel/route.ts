import { NextResponse } from "next/server";
import { requireApiKey } from "@/lib/api-auth";
import { apiSession, gatewayUrl } from "@/lib/api-session";
import { prisma } from "@/lib/db";
import { HttpError, route } from "@/lib/http";
import { dispatchSessionWebhook } from "@/lib/webhooks";

export const POST = route<{ params: Promise<{ id: string }> }>(async (req, context) => {
  const apiKey = await requireApiKey(req);
  const { id } = await context.params;
  const where = { id, apiKeyId: apiKey.id };
  const { count } = await prisma.paymentSession.updateMany({
    where: { ...where, status: { notIn: ["PAID", "CANCELLED"] } },
    data: { status: "CANCELLED" },
  });
  const session = await prisma.paymentSession.findFirst({ where });
  if (!session) throw new HttpError(404, "not_found", "Payment not found");
  if (session.status === "PAID") {
    throw new HttpError(409, "already_paid", "A paid payment cannot be cancelled");
  }
  if (count > 0) await dispatchSessionWebhook(id, "payment.cancelled");
  return NextResponse.json(apiSession(session, gatewayUrl(req)));
});
