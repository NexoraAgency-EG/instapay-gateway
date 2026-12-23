import { NextResponse } from "next/server";
import { getMerchantId } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { HttpError, badRequest, route, tooMany } from "@/lib/http";
import { isLimited } from "@/lib/rate-limit";
import { sendTestWebhook } from "@/lib/webhooks";

export const POST = route<{ params: Promise<{ id: string }> }>(async (req, context) => {
  const merchantId = await getMerchantId(req);
  if (!merchantId) throw new HttpError(401, "unauthorized", "Unauthorized");
  if (isLimited(`webhook-test:${merchantId}`, 10, 60_000)) throw tooMany();
  const { id } = await context.params;
  const apiKey = await prisma.apiKey.findFirst({ where: { id, merchantId } });
  if (!apiKey) throw new HttpError(404, "not_found", "API key not found");
  if (!apiKey.webhookUrl) throw badRequest("Add a webhook address to this key first");
  const { delivered, statusCode, responseBody } = await sendTestWebhook(
    apiKey.webhookUrl,
    apiKey.webhookSecret
  );
  return NextResponse.json({ delivered, statusCode, response: responseBody });
});
