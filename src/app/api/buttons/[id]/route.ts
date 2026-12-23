import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { piastersToEgp } from "@/lib/money";
import { isRateLimited } from "@/lib/rate-limit";
import { createPaymentSession, expireStaleSessions, getOrCreateSettings } from "@/lib/sessions";

type Context = { params: Promise<{ id: string }> };

const findButton = async (context: Context) => {
  const { id } = await context.params;
  const button = await prisma.payButton.findUnique({ where: { id } });
  return button?.isActive ? button : null;
};

const notFound = () =>
  NextResponse.json({ error: "This payment link is not available" }, { status: 404 });

export async function GET(_req: NextRequest, context: Context) {
  const button = await findButton(context);
  if (!button) return notFound();
  const { merchantName } = await getOrCreateSettings();
  return NextResponse.json({
    title: button.title,
    amount: piastersToEgp(button.amountPiasters),
    merchantName,
  });
}

/** Starts one order at the stored price. Nothing about the price comes from the page. */
export async function POST(req: NextRequest, context: Context) {
  // Each order reserves one of 99 unique amounts, so one visitor must not take them all.
  if (isRateLimited(req, "button", 5, 60_000)) {
    return NextResponse.json({ error: "Too many attempts. Wait a minute." }, { status: 429 });
  }
  const button = await findButton(context);
  if (!button) return notFound();

  await expireStaleSessions();
  const body = (await req.json().catch(() => ({}))) as { name?: unknown; phone?: unknown };
  const session = await createPaymentSession({
    amountEgp: piastersToEgp(button.amountPiasters),
    title: button.title,
    customerName: typeof body.name === "string" ? body.name.slice(0, 100) : undefined,
    customerPhone: typeof body.phone === "string" ? body.phone.slice(0, 30) : undefined,
    successUrl: button.successUrl ?? undefined,
    payButtonId: button.id,
  });
  return NextResponse.json({ checkoutPath: `/pay/${session.id}` }, { status: 201 });
}
