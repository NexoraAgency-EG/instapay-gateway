import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated, sha256 } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function POST(req: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await req.json()) as {
    name?: string;
    webhookUrl?: string;
  };
  if (!body.name?.trim()) {
    return NextResponse.json({ error: "Key name is required" }, { status: 400 });
  }

  const rawKey = `ipg_live_${crypto.randomBytes(18).toString("hex")}`;
  const webhookSecret = `whsec_${crypto.randomBytes(24).toString("hex")}`;

  const created = await prisma.apiKey.create({
    data: {
      name: body.name.trim(),
      keyPrefix: rawKey.slice(0, 16),
      keyHash: sha256(rawKey),
      webhookUrl: body.webhookUrl?.trim() || null,
      webhookSecret,
      isActive: true,
    },
  });

  return NextResponse.json(
    {
      id: created.id,
      name: created.name,
      rawKey, // Shown once!
      keyPrefix: created.keyPrefix,
      webhookUrl: created.webhookUrl,
      webhookSecret: created.webhookSecret,
    },
    { status: 201 }
  );
}

export async function PATCH(req: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await req.json()) as {
    id?: string;
    isActive?: boolean;
    webhookUrl?: string | null;
  };
  if (!body.id) {
    return NextResponse.json({ error: "API Key ID is required" }, { status: 400 });
  }

  const data: Record<string, unknown> = {};
  if (typeof body.isActive === "boolean") data.isActive = body.isActive;
  if (body.webhookUrl !== undefined) data.webhookUrl = body.webhookUrl?.trim() || null;

  const updated = await prisma.apiKey.update({
    where: { id: body.id },
    data,
  });

  return NextResponse.json({ ok: true, id: updated.id });
}
