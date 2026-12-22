import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { sha256 } from "@/lib/auth";
import { piastersToEgp } from "@/lib/money";
import { createPaymentSession, expireStaleSessions } from "@/lib/sessions";

async function authenticateApiKey(req: NextRequest) {
  const authHeader = req.headers.get("authorization") || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!token) return null;

  const keyHash = sha256(token);
  const apiKey = await prisma.apiKey.findUnique({
    where: { keyHash },
  });
  if (!apiKey || !apiKey.isActive) return null;

  await prisma.apiKey.update({
    where: { id: apiKey.id },
    data: { lastUsedAt: new Date() },
  });
  return apiKey;
}

export async function POST(req: NextRequest) {
  const apiKey = await authenticateApiKey(req);
  if (!apiKey) {
    return NextResponse.json({ error: "Unauthorized: invalid or missing Bearer API key" }, { status: 401 });
  }

  try {
    await expireStaleSessions();
    const body = (await req.json()) as {
      amount?: number;
      title?: string;
      description?: string;
      instapayLink?: string;
      orderRef?: string;
      customerName?: string;
      customerEmail?: string;
      customerPhone?: string;
      successUrl?: string;
      cancelUrl?: string;
      metadata?: Record<string, unknown>;
      expiryMinutes?: number;
    };

    if (typeof body.amount !== "number" || !Number.isFinite(body.amount) || body.amount <= 0) {
      return NextResponse.json({ error: "Field 'amount' (positive number in EGP) is required" }, { status: 400 });
    }
    if (!body.title || typeof body.title !== "string" || !body.title.trim()) {
      return NextResponse.json({ error: "Field 'title' is required" }, { status: 400 });
    }

    const session = await createPaymentSession({
      amountEgp: body.amount,
      title: body.title,
      description: body.description,
      instapayLink: body.instapayLink,
      orderRef: body.orderRef,
      customerName: body.customerName,
      customerEmail: body.customerEmail,
      customerPhone: body.customerPhone,
      successUrl: body.successUrl,
      cancelUrl: body.cancelUrl,
      metadata: body.metadata,
      expiryMinutes: body.expiryMinutes,
      apiKeyId: apiKey.id,
    });

    const baseUrl = process.env.APP_URL || req.nextUrl.origin;
    return NextResponse.json(
      {
        id: session.id,
        status: session.status,
        orderRef: session.orderRef,
        title: session.title,
        amount: piastersToEgp(session.amountPiasters),
        payableAmount: piastersToEgp(session.payablePiasters),
        currency: session.currency,
        checkoutUrl: `${baseUrl}/pay/${session.id}`,
        expiresAt: session.expiresAt.toISOString(),
        createdAt: session.createdAt.toISOString(),
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create session" },
      { status: 400 }
    );
  }
}

export async function GET(req: NextRequest) {
  const apiKey = await authenticateApiKey(req);
  if (!apiKey) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await expireStaleSessions();
  const status = req.nextUrl.searchParams.get("status") || undefined;
  const orderRef = req.nextUrl.searchParams.get("orderRef") || undefined;

  const sessions = await prisma.paymentSession.findMany({
    where: {
      apiKeyId: apiKey.id,
      ...(status ? { status } : {}),
      ...(orderRef ? { orderRef } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  return NextResponse.json({
    data: sessions.map((s) => ({
      id: s.id,
      orderRef: s.orderRef,
      title: s.title,
      status: s.status,
      amount: piastersToEgp(s.amountPiasters),
      payableAmount: piastersToEgp(s.payablePiasters),
      currency: s.currency,
      verificationMethod: s.verificationMethod,
      paidAt: s.paidAt?.toISOString() ?? null,
      expiresAt: s.expiresAt.toISOString(),
      createdAt: s.createdAt.toISOString(),
    })),
  });
}
