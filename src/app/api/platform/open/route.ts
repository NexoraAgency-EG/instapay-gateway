import { NextResponse } from "next/server";
import { readJson, route } from "@/lib/http";
import { isOperator, operatorToken, setAuthCookie } from "@/lib/auth";
import { prisma } from "@/lib/db";

export const POST = route(async (req) => {
  if (!(await isOperator(req))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { merchantId } = await readJson<{ merchantId?: unknown }>(req);
  let target: string | null = null;
  if (typeof merchantId === "string") {
    const merchant = await prisma.merchant.findUnique({ where: { id: merchantId } });
    if (!merchant) return NextResponse.json({ error: "Merchant not found" }, { status: 404 });
    target = merchant.id;
  }
  const res = NextResponse.json({ ok: true });
  setAuthCookie(res, operatorToken(target));
  return res;
});
