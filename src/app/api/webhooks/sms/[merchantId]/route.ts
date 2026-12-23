import { NextResponse } from "next/server";
import { readJson, route, tooMany } from "@/lib/http";
import { isRateLimited } from "@/lib/rate-limit";
import { processIncomingPayment } from "@/lib/incoming-payments";
import { getActiveSettings } from "@/lib/merchants";
import { safeEqual } from "@/lib/secrets";

export const POST = route<{ params: Promise<{ merchantId: string }> }>(async (req, context) => {
  if (isRateLimited(req, "sms", 240, 60_000)) throw tooMany();
  const { merchantId } = await context.params;
  const settings = await getActiveSettings(merchantId);

  const providedSecret =
    req.headers.get("x-webhook-secret") ||
    req.nextUrl.searchParams.get("secret") ||
    "";

  const expected = settings?.smsWebhookSecret || "";
  if (expected.length === 0 || !safeEqual(providedSecret, expected)) {
    return NextResponse.json({ error: "Invalid SMS webhook secret" }, { status: 401 });
  }

  const body = await readJson<{
    sender?: string;
    message?: string;
    text?: string;
    body?: string;
    isSimulation?: boolean;
  }>(req);

  const text = (value: unknown, max: number) =>
    typeof value === "string" ? value.trim().slice(0, max) : "";
  const message = text(body.message || body.text || body.body, 2000);
  if (!message) {
    return NextResponse.json({ error: "Missing 'message' or 'text' field" }, { status: 400 });
  }

  const result = await processIncomingPayment({
    merchantId,
    sender: text(body.sender, 100) || "BANK_SMS",
    message,
    source: "SMS",
    isSimulation: body.isSimulation === true,
  });
  return NextResponse.json(result);
});
