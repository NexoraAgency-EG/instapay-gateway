import { NextRequest, NextResponse } from "next/server";
import { sha256 } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getOrCreateSettings } from "@/lib/sessions";

/**
 * Lets a store plugin connect with the API key alone: it registers where it wants
 * payment events and receives the secret that signs them.
 */
export async function PUT(req: NextRequest) {
  const header = req.headers.get("authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  const apiKey = token
    ? await prisma.apiKey.findUnique({ where: { keyHash: sha256(token) } })
    : null;
  if (!apiKey?.isActive) {
    return NextResponse.json({ error: "Unauthorized: invalid or missing Bearer API key" }, { status: 401 });
  }

  const body = (await req.json().catch(() => ({}))) as { url?: unknown };
  const url = typeof body.url === "string" ? body.url.trim() : "";
  if (!/^https?:\/\/[^\s]+$/i.test(url) || url.length > 500) {
    return NextResponse.json({ error: "Field 'url' must be an http(s) address" }, { status: 400 });
  }
  await prisma.apiKey.update({
    where: { id: apiKey.id },
    data: { webhookUrl: url, lastUsedAt: new Date() },
  });
  const { merchantName } = await getOrCreateSettings();
  return NextResponse.json({ ok: true, merchantName, webhookSecret: apiKey.webhookSecret });
}
