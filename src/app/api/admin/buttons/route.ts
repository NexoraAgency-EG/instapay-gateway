import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { egpToPiasters } from "@/lib/money";

export async function POST(req: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = (await req.json().catch(() => ({}))) as {
    title?: string;
    amount?: number;
    successUrl?: string;
  };
  const title = body.title?.trim().slice(0, 120);
  if (!title) return NextResponse.json({ error: "Title is required" }, { status: 400 });
  if (typeof body.amount !== "number" || !(body.amount >= 1 && body.amount <= 1_000_000)) {
    return NextResponse.json({ error: "Amount must be between 1 and 1,000,000 EGP" }, { status: 400 });
  }
  const successUrl = body.successUrl?.trim() || null;
  if (successUrl && !/^https?:\/\//i.test(successUrl)) {
    return NextResponse.json({ error: "Success URL must start with https://" }, { status: 400 });
  }
  const button = await prisma.payButton.create({
    data: {
      id: `btn_${crypto.randomBytes(9).toString("hex")}`,
      title,
      amountPiasters: egpToPiasters(body.amount),
      successUrl,
    },
  });
  return NextResponse.json({ id: button.id }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = (await req.json().catch(() => ({}))) as { id?: string; isActive?: boolean };
  if (!body.id || typeof body.isActive !== "boolean") {
    return NextResponse.json({ error: "Button id and isActive are required" }, { status: 400 });
  }
  const { count } = await prisma.payButton.updateMany({
    where: { id: body.id },
    data: { isActive: body.isActive },
  });
  return count > 0
    ? NextResponse.json({ ok: true })
    : NextResponse.json({ error: "Button not found" }, { status: 404 });
}
