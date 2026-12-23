import { NextResponse } from "next/server";
import { readJson, route } from "@/lib/http";
import { getMerchantId } from "@/lib/auth";
import { setKnownBalance } from "@/lib/balance";

export const POST = route(async (req) => {
  const merchantId = await getMerchantId(req);
  if (!merchantId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = await readJson<{
    sender?: unknown;
    balancePiasters?: unknown;
  }>(req);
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
  await setKnownBalance(merchantId, sender, balance as number | null);
  return NextResponse.json({ ok: true });
});
