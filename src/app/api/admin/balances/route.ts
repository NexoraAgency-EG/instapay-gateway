import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { setKnownBalance } from "@/lib/balance";

export async function POST(req: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = (await req.json().catch(() => ({}))) as {
    sender?: unknown;
    balancePiasters?: unknown;
  };
  const { sender, balancePiasters: balance } = body;
  if (typeof sender !== "string" || !sender.trim()) {
    return NextResponse.json({ error: "Bank sender name is required" }, { status: 400 });
  }
  const isValid =
    balance === null ||
    (typeof balance === "number" &&
      Number.isSafeInteger(balance) &&
      balance >= 0 &&
      balance <= 2_000_000_000);
  if (!isValid) {
    return NextResponse.json({ error: "Balance is not a valid amount" }, { status: 400 });
  }
  await setKnownBalance(sender, balance as number | null);
  return NextResponse.json({ ok: true });
}
