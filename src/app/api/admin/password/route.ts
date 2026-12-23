import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { readJson, route } from "@/lib/http";
import { getAuth, setAuthCookie, userToken } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { hashPassword, passwordProblem } from "@/lib/merchants";
import { isLimited } from "@/lib/rate-limit";

export const POST = route(async (req) => {
  const auth = await getAuth(req);
  if (auth?.role !== "merchant") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (isLimited(`password:${auth.userId}`, 10, 60 * 60_000)) {
    return NextResponse.json({ error: "Too many attempts. Try again later." }, { status: 429 });
  }
  const body = await readJson<{ current?: unknown; next?: unknown }>(req);
  const problem = passwordProblem(body.next);
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });

  const user = await prisma.user.findUniqueOrThrow({ where: { id: auth.userId } });
  const current = typeof body.current === "string" ? body.current : "";
  if (!(await bcrypt.compare(current, user.passwordHash))) {
    return NextResponse.json({ error: "Current password is wrong" }, { status: 400 });
  }
  const updated = await prisma.user.update({
    where: { id: user.id },
    data: {
      passwordHash: await hashPassword(body.next as string),
      tokenVersion: { increment: 1 },
    },
  });
  const res = NextResponse.json({ ok: true });
  setAuthCookie(res, userToken(updated));
  return res;
});
