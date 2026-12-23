import { NextResponse } from "next/server";
import { readJson, route } from "@/lib/http";
import { isOperator } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { OFFLINE_AFTER_MS } from "@/lib/devices";
import { createMerchant, generatePassword, normalizeEmail } from "@/lib/merchants";
import { piastersToEgp } from "@/lib/money";

export const GET = route(async (req) => {
  if (!(await isOperator(req))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const [merchants, paid] = await Promise.all([
    prisma.merchant.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        settings: { select: { ipaAddress: true } },
        users: { select: { email: true, lastLoginAt: true } },
        devices: { select: { lastSeenAt: true } },
        _count: { select: { apiKeys: true } },
      },
    }),
    prisma.paymentSession.groupBy({
      by: ["merchantId"],
      where: { status: "PAID" },
      _count: true,
      _sum: { payablePiasters: true },
      _max: { paidAt: true },
    }),
  ]);
  const paidBy = new Map(paid.map((row) => [row.merchantId, row]));

  return NextResponse.json({
    merchants: merchants.map((m) => ({
      id: m.id,
      name: m.name,
      status: m.status,
      contactName: m.contactName,
      phone: m.phone,
      about: m.about,
      createdAt: m.createdAt,
      email: m.users[0]?.email ?? null,
      lastLoginAt: m.users[0]?.lastLoginAt ?? null,
      ipaAddress: m.settings?.ipaAddress ?? "",
      apiKeys: m._count.apiKeys,
      phones: m.devices.length,
      phonesOnline: m.devices.filter((d) => Date.now() - d.lastSeenAt.getTime() < OFFLINE_AFTER_MS)
        .length,
      paidCount: paidBy.get(m.id)?._count ?? 0,
      paidEgp: piastersToEgp(paidBy.get(m.id)?._sum.payablePiasters ?? 0),
      lastPaidAt: paidBy.get(m.id)?._max.paidAt ?? null,
    })),
  });
});

export const POST = route(async (req) => {
  if (!(await isOperator(req))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = await readJson<{ name?: unknown; email?: unknown }>(req);
  const name = typeof body.name === "string" ? body.name.trim().slice(0, 100) : "";
  if (!name) return NextResponse.json({ error: "Business name is required" }, { status: 400 });

  const wantsLogin = typeof body.email === "string" && body.email.trim() !== "";
  const email = normalizeEmail(body.email);
  if (wantsLogin && !email) {
    return NextResponse.json({ error: "Email is not valid" }, { status: 400 });
  }
  const password = email ? generatePassword() : null;
  try {
    const merchant = await createMerchant({
      name,
      status: "ACTIVE",
      login: email && password ? { email, password } : undefined,
    });
    return NextResponse.json({ id: merchant.id, email, password }, { status: 201 });
  } catch (err) {
    if ((err as { code?: string }).code !== "P2002") throw err;
    return NextResponse.json({ error: "This email already has an account" }, { status: 409 });
  }
});
