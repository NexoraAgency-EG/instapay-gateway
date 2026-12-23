import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { readJson, route, textField } from "@/lib/http";
import { getMerchantId, sha256 } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { webhookUrlProblem } from "@/lib/outbound";

export const POST = route(async (req) => {
  const merchantId = await getMerchantId(req);
  if (!merchantId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await readJson<{
    name?: string;
    webhookUrl?: string;
  }>(req);
  const name = textField(body, "name", 100);
  if (!name) {
    return NextResponse.json({ error: "Key name is required" }, { status: 400 });
  }

  const webhookUrl = textField(body, "webhookUrl", 500) ?? null;
  const urlProblem = webhookUrl ? webhookUrlProblem(webhookUrl) : null;
  if (urlProblem) return NextResponse.json({ error: urlProblem }, { status: 400 });

  const rawKey = `ipg_live_${crypto.randomBytes(18).toString("hex")}`;
  const webhookSecret = `whsec_${crypto.randomBytes(24).toString("hex")}`;

  const created = await prisma.apiKey.create({
    data: {
      merchantId,
      name,
      keyPrefix: rawKey.slice(0, 16),
      keyHash: sha256(rawKey),
      webhookUrl,
      webhookSecret,
      isActive: true,
    },
  });

  return NextResponse.json(
    {
      id: created.id,
      name: created.name,
      rawKey,
      keyPrefix: created.keyPrefix,
      webhookUrl: created.webhookUrl,
      webhookSecret: created.webhookSecret,
    },
    { status: 201 }
  );
});

export const PATCH = route(async (req) => {
  const merchantId = await getMerchantId(req);
  if (!merchantId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await readJson<{
    id?: string;
    isActive?: boolean;
    webhookUrl?: string | null;
  }>(req);
  if (typeof body.id !== "string" || !body.id) {
    return NextResponse.json({ error: "API Key ID is required" }, { status: 400 });
  }

  const data: Record<string, unknown> = {};
  if (typeof body.isActive === "boolean") data.isActive = body.isActive;
  if (body.webhookUrl !== undefined) {
    const webhookUrl = textField(body, "webhookUrl", 500) ?? null;
    const urlProblem = webhookUrl ? webhookUrlProblem(webhookUrl) : null;
    if (urlProblem) return NextResponse.json({ error: urlProblem }, { status: 400 });
    data.webhookUrl = webhookUrl;
  }

  const { count } = await prisma.apiKey.updateMany({
    where: { id: body.id, merchantId },
    data,
  });
  return count > 0
    ? NextResponse.json({ ok: true, id: body.id })
    : NextResponse.json({ error: "API key not found" }, { status: 404 });
});
