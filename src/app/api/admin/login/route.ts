import { NextRequest, NextResponse } from "next/server";
import {
  getAdminCookieName,
  signAdminToken,
  validateAdminCredentials,
} from "@/lib/auth";
import { getAdminConfigError } from "@/lib/secrets";

export async function POST(req: NextRequest) {
  const configError = getAdminConfigError();
  if (configError) {
    return NextResponse.json({ error: configError }, { status: 503 });
  }

  const body = (await req.json()) as { username?: string; password?: string };
  const username = (body.username || "").trim();
  const password = body.password || "";

  if (!validateAdminCredentials(username, password)) {
    return NextResponse.json({ error: "Invalid username or password" }, { status: 401 });
  }

  const token = signAdminToken(username);
  const res = NextResponse.json({ ok: true, username });
  res.cookies.set(getAdminCookieName(), token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 7 * 24 * 60 * 60,
  });
  return res;
}
