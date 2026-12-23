import { NextResponse } from "next/server";
import { readJson, route } from "@/lib/http";
import { isOperator } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { generatePassword, hashPassword } from "@/lib/merchants";

type Context = { params: Promise<{ id: string }> };

export const PATCH = route<Context>(async (req, context) => {
  if (!(await isOperator(req))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await context.params;
  const { action } = await readJson<{ action?: string }>(req);

  if (action === "approve" || action === "suspend") {
    const { count } = await prisma.merchant.updateMany({
      where: { id },
      data:
        action === "approve"
          ? { status: "ACTIVE", approvedAt: new Date() }
          : { status: "SUSPENDED" },
    });
    return count > 0
      ? NextResponse.json({ ok: true })
      : NextResponse.json({ error: "Merchant not found" }, { status: 404 });
  }

  if (action === "reset-password") {
    const user = await prisma.user.findFirst({ where: { merchantId: id } });
    if (!user) return NextResponse.json({ error: "This merchant has no login" }, { status: 404 });
    const password = generatePassword();
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: await hashPassword(password), tokenVersion: { increment: 1 } },
    });
    return NextResponse.json({ email: user.email, password });
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
});

export const DELETE = route<Context>(async (req, context) => {
  if (!(await isOperator(req))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await context.params;
  const { count } = await prisma.merchant.deleteMany({
    where: { id, status: "PENDING", approvedAt: null },
  });
  return count > 0
    ? NextResponse.json({ ok: true })
    : NextResponse.json({ error: "Only a waiting request can be declined" }, { status: 409 });
});
