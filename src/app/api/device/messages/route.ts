import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { authenticateDevice } from "@/lib/devices";
import { processIncomingPayment } from "@/lib/incoming-payments";

export async function POST(req: NextRequest) {
  const device = await authenticateDevice(req);
  if (!device) return NextResponse.json({ error: "Unknown device" }, { status: 401 });

  const body = (await req.json().catch(() => ({}))) as {
    eventId?: unknown;
    source?: unknown;
    sender?: unknown;
    message?: unknown;
    receivedAt?: unknown;
  };
  const { eventId, source, sender, message, receivedAt } = body;
  if (
    typeof eventId !== "string" ||
    !/^[A-Za-z0-9-]{8,64}$/.test(eventId) ||
    (source !== "SMS" && source !== "APP") ||
    typeof sender !== "string" ||
    !sender.trim() ||
    typeof message !== "string" ||
    !message.trim() ||
    typeof receivedAt !== "number" ||
    !Number.isFinite(receivedAt)
  ) {
    return NextResponse.json({ error: "Invalid message" }, { status: 400 });
  }

  // A message proves the phone is alive, even if Android delays its next report.
  await prisma.device.updateMany({ where: { id: device.id }, data: { lastSeenAt: new Date() } });

  const result = await processIncomingPayment({
    eventId: `${device.id}:${eventId}`,
    source,
    sender: sender.trim().slice(0, 100),
    message: message.trim().slice(0, 2000),
    receivedAt: new Date(receivedAt),
    device,
  });
  return NextResponse.json({ ok: true, status: result.status });
}
