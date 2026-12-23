import { NextRequest, NextResponse } from "next/server";
import { pairDevice } from "@/lib/devices";
import { isRateLimited } from "@/lib/rate-limit";
import { getOrCreateSettings } from "@/lib/sessions";

export async function POST(req: NextRequest) {
  if (isRateLimited(req, "pair", 10, 60_000)) {
    return NextResponse.json({ error: "Too many attempts. Wait a minute." }, { status: 429 });
  }
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const paired = await pairDevice(body);
  if (!paired) {
    return NextResponse.json(
      { error: "This code expired or was already used. Create a new one in the dashboard." },
      { status: 400 }
    );
  }
  const { merchantName } = await getOrCreateSettings();
  return NextResponse.json({ ...paired, merchantName }, { status: 201 });
}
