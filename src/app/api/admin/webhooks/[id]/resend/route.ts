import { NextResponse } from "next/server";
import { getMerchantId } from "@/lib/auth";
import { HttpError, route } from "@/lib/http";
import { resendWebhook } from "@/lib/webhooks";

export const POST = route<{ params: Promise<{ id: string }> }>(async (req, context) => {
  const merchantId = await getMerchantId(req);
  if (!merchantId) throw new HttpError(401, "unauthorized", "Unauthorized");
  const { id } = await context.params;
  const result = await resendWebhook(merchantId, id);
  if (!result) throw new HttpError(404, "not_found", "Webhook delivery not found");
  return NextResponse.json({ ok: true, delivered: result.delivered });
});
