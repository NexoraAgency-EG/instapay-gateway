import { NextRequest, NextResponse } from "next/server";
import QRCode from "qrcode";
import { isAdminAuthenticated } from "@/lib/auth";
import { createPairingCode } from "@/lib/devices";

export async function POST(req: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const baseUrl = (process.env.APP_URL || req.nextUrl.origin).replace(/\/+$/, "");
  const { code, expiresAt } = await createPairingCode();
  // The code sits after "#", which browsers never send, so it stays out of logs.
  const url = `${baseUrl}/pair#${code}`;
  return NextResponse.json({
    url,
    expiresAt,
    qrDataUrl: await QRCode.toDataURL(url, { width: 320, margin: 2 }),
    warning: baseUrl.startsWith("https://")
      ? null
      : "The phone app only connects to https:// addresses. Set APP_URL to your public address.",
  });
}
