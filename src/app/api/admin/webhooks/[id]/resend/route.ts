import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { dispatchSessionWebhook, type WebhookEventType } from "@/lib/webhooks";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const delivery = await prisma.webhookDelivery.findUnique({ where: { id } });
  if (!delivery) {
    return NextResponse.json({ error: "Webhook delivery not found" }, { status: 404 });
  }

  await dispatchSessionWebhook(delivery.sessionId, delivery.event as WebhookEventType);
  return NextResponse.json({ ok: true });
}
