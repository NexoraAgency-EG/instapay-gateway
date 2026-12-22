import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { piastersToEgp } from "@/lib/money";
import { createPaymentSession } from "@/lib/sessions";

export async function POST(req: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = (await req.json()) as {
      amount?: number;
      title?: string;
      description?: string;
      instapayLink?: string;
      orderRef?: string;
      customerName?: string;
      customerEmail?: string;
      isPaymentLink?: boolean;
      expiryMinutes?: number;
    };

    if (typeof body.amount !== "number" || !Number.isFinite(body.amount) || body.amount <= 0) {
      return NextResponse.json({ error: "Positive amount (EGP) is required" }, { status: 400 });
    }
    if (!body.title?.trim()) {
      return NextResponse.json({ error: "Title is required" }, { status: 400 });
    }

    const session = await createPaymentSession({
      amountEgp: body.amount,
      title: body.title,
      description: body.description,
      instapayLink: body.instapayLink,
      orderRef: body.orderRef,
      customerName: body.customerName,
      customerEmail: body.customerEmail,
      isPaymentLink: Boolean(body.isPaymentLink),
      expiryMinutes: body.expiryMinutes,
    });

    const baseUrl = process.env.APP_URL || req.nextUrl.origin;
    return NextResponse.json(
      {
        id: session.id,
        checkoutUrl: `${baseUrl}/pay/${session.id}`,
        payableAmount: piastersToEgp(session.payablePiasters),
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
