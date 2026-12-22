import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { markSessionPaid, markSessionRejected } from "@/lib/sessions";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const body = (await req.json()) as {
    action?: "approve" | "reject";
    note?: string;
  };

  if (body.action === "approve") {
    const { session } = await markSessionPaid({
      sessionId: id,
      verificationMethod: "ADMIN_MANUAL",
      reviewNote: body.note?.trim() || "Approved from Admin Dashboard",
    });
    return NextResponse.json({ ok: true, status: session.status });
  }

  if (body.action === "reject") {
    const { session, changed } = await markSessionRejected({
      sessionId: id,
      reviewNote: body.note?.trim() || "Rejected from Admin Dashboard",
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
}
