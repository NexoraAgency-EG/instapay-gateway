import { NextRequest, NextResponse } from "next/server";
import { processIncomingPayment } from "@/lib/incoming-payments";
import { getOrCreateSettings } from "@/lib/sessions";
import { safeEqual } from "@/lib/secrets";

/** For generic forwarders (SMS Forwarder, MacroDroid, Tasker) and the dashboard simulator. */
export async function POST(req: NextRequest) {
  const settings = await getOrCreateSettings();

  // Accept secret via header or query string so Android SMS Forwarder / MacroDroid / Tasker work easily
  const providedSecret =
    req.headers.get("x-webhook-secret") ||
    req.nextUrl.searchParams.get("secret") ||
    "";

  const expected = settings.smsWebhookSecret || "";
  if (expected.length === 0 || !safeEqual(providedSecret, expected)) {
    return NextResponse.json({ error: "Invalid SMS webhook secret" }, { status: 401 });
  }

  const body = (await req.json()) as {
    sender?: string;
    message?: string;
    text?: string;
    body?: string;
    isSimulation?: boolean;
  };

  const message = (body.message || body.text || body.body || "").trim();
  if (!message) {
    return NextResponse.json({ error: "Missing 'message' or 'text' field" }, { status: 400 });
  }

  const result = await processIncomingPayment({
    sender: (body.sender || "BANK_SMS").trim(),
    message,
    source: "SMS",
    isSimulation: body.isSimulation,
  });
  return NextResponse.json(result);
}
