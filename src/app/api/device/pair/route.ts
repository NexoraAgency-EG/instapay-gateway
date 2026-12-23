import { NextResponse } from "next/server";
import { readJson, route } from "@/lib/http";
import { pairDevice } from "@/lib/devices";
import { isRateLimited } from "@/lib/rate-limit";
import { getSettings } from "@/lib/merchants";

export const POST = route(async (req) => {
  if (isRateLimited(req, "pair", 10, 60_000)) {
    return NextResponse.json({ error: "Too many attempts. Wait a minute." }, { status: 429 });
  }
  const body = await readJson(req);
  const paired = await pairDevice(body);
  if (!paired) {
    return NextResponse.json(
      { error: "This code expired or was already used. Create a new one in the dashboard." },
      { status: 400 }
    );
  }
  const { merchantId, ...credentials } = paired;
  const { merchantName } = await getSettings(merchantId);
  return NextResponse.json({ ...credentials, merchantName }, { status: 201 });
});
