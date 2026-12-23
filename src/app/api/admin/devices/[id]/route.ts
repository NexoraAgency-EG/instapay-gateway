import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { prisma } from "@/lib/db";

/** Disconnects a phone. Its past messages stay in the log. */
export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await context.params;
  const { count } = await prisma.device.deleteMany({ where: { id } });
  return count > 0
    ? NextResponse.json({ ok: true })
    : NextResponse.json({ error: "Device not found" }, { status: 404 });
}
