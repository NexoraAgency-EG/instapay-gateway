import { NextResponse } from "next/server";
import { readJson, route } from "@/lib/http";
import { prisma } from "@/lib/db";
import { authenticateDevice } from "@/lib/devices";
import { processIncomingPayment } from "@/lib/incoming-payments";

export const POST = route(async (req) => {
  const device = await authenticateDevice(req);
  if (!device) return NextResponse.json({ error: "Unknown device" }, { status: 401 });
  // Not 401: that would make the phone forget its connection. It keeps its messages and retries.
  if (device.merchant.status !== "ACTIVE") {
    return NextResponse.json({ error: "This account is suspended" }, { status: 403 });
  }

  const body = await readJson<{
    eventId?: unknown;
    source?: unknown;
    sender?: unknown;
    message?: unknown;
    receivedAt?: unknown;
  }>(req);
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

  await prisma.device.updateMany({ where: { id: device.id }, data: { lastSeenAt: new Date() } });

  const result = await processIncomingPayment({
    merchantId: device.merchantId,
    eventId: `${device.id}:${eventId}`,
    source,
    sender: sender.trim().slice(0, 100),
    message: message.trim().slice(0, 2000),
    receivedAt: new Date(receivedAt),
    device,
  });
  return NextResponse.json({ ok: true, status: result.status });
});
