import { NextResponse } from "next/server";
import { route } from "@/lib/http";
import QRCode from "qrcode";
import { getMerchantId } from "@/lib/auth";
import { createPairingCode } from "@/lib/devices";

export const POST = route(async (req) => {
  const merchantId = await getMerchantId(req);
  if (!merchantId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const baseUrl = (process.env.APP_URL || req.nextUrl.origin).replace(/\/+$/, "");
  const { code, expiresAt } = await createPairingCode(merchantId);
  const url = `${baseUrl}/pair#${code}`;
  return NextResponse.json({
    url,
    expiresAt,
    qrDataUrl: await QRCode.toDataURL(url, { width: 320, margin: 2 }),
    warning: baseUrl.startsWith("https://")
      ? null
      : "The phone app only connects to https:// addresses. Set APP_URL to your public address.",
  });
});
