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
    const updated = await markSessionPaid({
      sessionId: id,
      verificationMethod: "ADMIN_MANUAL",
      reviewNote: body.note?.trim() || "Approved from Admin Dashboard",
    });
    return NextResponse.json({ ok: true, status: updated.status });
  }

  if (body.action === "reject") {
    const updated = await markSessionRejected({
      sessionId: id,
      reviewNote: body.note?.trim() || "Rejected from Admin Dashboard",
    });
    return NextResponse.json({ ok: true, status: updated.status });
  }

  return NextResponse.json({ error: "Invalid action" }, { status: 400 });
}
