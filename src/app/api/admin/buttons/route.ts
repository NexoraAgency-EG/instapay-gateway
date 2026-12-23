import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { readJson, route, textField } from "@/lib/http";
import { getMerchantId } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { egpToPiasters } from "@/lib/money";
import { normalizeReturnUrl } from "@/lib/sessions";

export const POST = route(async (req) => {
  const merchantId = await getMerchantId(req);
  if (!merchantId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = await readJson<{
    title?: string;
    amount?: number;
    successUrl?: string;
  }>(req);
  const title = textField(body, "title", 120);
  if (!title) return NextResponse.json({ error: "Title is required" }, { status: 400 });
  if (typeof body.amount !== "number" || !(body.amount >= 1 && body.amount <= 1_000_000)) {
    return NextResponse.json({ error: "Amount must be between 1 and 1,000,000 EGP" }, { status: 400 });
  }
  const successUrl = normalizeReturnUrl(textField(body, "successUrl", 2000));
  const button = await prisma.payButton.create({
    data: {
      merchantId,
      id: `btn_${crypto.randomBytes(9).toString("hex")}`,
      title,
      amountPiasters: egpToPiasters(body.amount),
      successUrl,
    },
  });
  return NextResponse.json({ id: button.id }, { status: 201 });
});

export const PATCH = route(async (req) => {
  const merchantId = await getMerchantId(req);
  if (!merchantId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = await readJson<{ id?: string; isActive?: boolean }>(req);
  if (typeof body.id !== "string" || typeof body.isActive !== "boolean") {
    return NextResponse.json({ error: "Button id and isActive are required" }, { status: 400 });
  }
  const { count } = await prisma.payButton.updateMany({
    where: { id: body.id, merchantId },
    data: { isActive: body.isActive },
  });
  return count > 0
    ? NextResponse.json({ ok: true })
    : NextResponse.json({ error: "Button not found" }, { status: 404 });
});
