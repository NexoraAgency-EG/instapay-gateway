import { NextResponse } from "next/server";
import { readJson, route, textField } from "@/lib/http";
import { getMerchantId } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { markSessionPaid, markSessionRejected } from "@/lib/sessions";

export const POST = route<{ params: Promise<{ id: string }> }>(async (req, context) => {
  const merchantId = await getMerchantId(req);
  if (!merchantId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  if (!(await prisma.paymentSession.findFirst({ where: { id, merchantId } }))) {
    return NextResponse.json({ error: "Payment not found" }, { status: 404 });
  }
  const body = await readJson<{
    action?: "approve" | "reject";
    note?: string;
  }>(req);

  const note = textField(body, "note", 500);
  if (body.action === "approve") {
    const { session } = await markSessionPaid({
      merchantId,
      sessionId: id,
      verificationMethod: "ADMIN_MANUAL",
      reviewNote: note || "Approved from Admin Dashboard",
    });
    return NextResponse.json({ ok: true, status: session.status });
  }

  if (body.action === "reject") {
    const { session, changed } = await markSessionRejected({
      merchantId,
      sessionId: id,
      reviewNote: note || "Rejected from Admin Dashboard",
    });
    if (!changed) {
      return NextResponse.json(
        { error: "Payment is already confirmed and cannot be rejected", status: session.status },
        { status: 409 }
      );
    }
    return NextResponse.json({ ok: true, status: session.status });
  }

  return NextResponse.json({ error: "Invalid action" }, { status: 400 });
});
