import { NextResponse } from "next/server";
import { readJson, route } from "@/lib/http";
import { authenticateDevice, recordHeartbeat } from "@/lib/devices";

export const POST = route(async (req) => {
  const device = await authenticateDevice(req);
  if (!device) return NextResponse.json({ error: "Unknown device" }, { status: 401 });
  // Not 401: that would make the phone forget its connection. It keeps its messages and retries.
  if (device.merchant.status !== "ACTIVE") {
    return NextResponse.json({ error: "This account is suspended" }, { status: 403 });
  }
  const body = await readJson(req);
  await recordHeartbeat(device.id, body);
  return NextResponse.json({ ok: true });
});
