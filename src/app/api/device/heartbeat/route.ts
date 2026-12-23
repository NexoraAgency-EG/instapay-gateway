import { NextRequest, NextResponse } from "next/server";
import { authenticateDevice, recordHeartbeat } from "@/lib/devices";

export async function POST(req: NextRequest) {
  const device = await authenticateDevice(req);
  if (!device) return NextResponse.json({ error: "Unknown device" }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  await recordHeartbeat(device.id, body);
  return NextResponse.json({ ok: true });
}
