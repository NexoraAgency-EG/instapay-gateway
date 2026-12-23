import { NextResponse } from "next/server";
import { readJson, route } from "@/lib/http";
import { prisma } from "@/lib/db";
import { piastersToEgp } from "@/lib/money";
import { isRateLimited } from "@/lib/rate-limit";
import { getSettings } from "@/lib/merchants";
import { createPaymentSession, expireStaleSessions } from "@/lib/sessions";

type Context = { params: Promise<{ id: string }> };

const findButton = async (context: Context) => {
  const { id } = await context.params;
  const button = await prisma.payButton.findUnique({ where: { id }, include: { merchant: true } });
  return button?.isActive && button.merchant.status === "ACTIVE" ? button : null;
};

const notFound = () =>
  NextResponse.json({ error: "This payment link is not available" }, { status: 404 });

export const GET = route<Context>(async (_req, context) => {
  const button = await findButton(context);
  if (!button) return notFound();
  const { merchantName } = await getSettings(button.merchantId);
  return NextResponse.json({
    title: button.title,
    amount: piastersToEgp(button.amountPiasters),
    merchantName,
  });
});

export const POST = route<Context>(async (req, context) => {
  if (isRateLimited(req, "button", 5, 60_000)) {
    return NextResponse.json({ error: "Too many attempts. Wait a minute." }, { status: 429 });
  }
  const button = await findButton(context);
  if (!button) return notFound();

  await expireStaleSessions();
  const body = await readJson<{ name?: unknown; phone?: unknown }>(req);
  const session = await createPaymentSession({
    merchantId: button.merchantId,
    amountEgp: piastersToEgp(button.amountPiasters),
    title: button.title,
    customerName: typeof body.name === "string" ? body.name.slice(0, 100) : undefined,
    customerPhone: typeof body.phone === "string" ? body.phone.slice(0, 30) : undefined,
    successUrl: button.successUrl ?? undefined,
    payButtonId: button.id,
  });
  return NextResponse.json({ checkoutPath: `/pay/${session.id}` }, { status: 201 });
});
