import { NextResponse } from "next/server";
import { route } from "@/lib/http";
import { getMerchantId } from "@/lib/auth";
import { prisma } from "@/lib/db";

export const DELETE = route<{ params: Promise<{ id: string }> }>(async (req, context) => {
  const merchantId = await getMerchantId(req);
  if (!merchantId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await context.params;
  const { count } = await prisma.device.deleteMany({ where: { id, merchantId } });
  return count > 0
    ? NextResponse.json({ ok: true })
    : NextResponse.json({ error: "Device not found" }, { status: 404 });
});
