import { NextResponse } from "next/server";
import { readJson, route } from "@/lib/http";
import { login, setAuthCookie } from "@/lib/auth";
import { isHosted } from "@/lib/mode";
import { isRateLimited } from "@/lib/rate-limit";
import { getAdminConfigError } from "@/lib/secrets";

const REFUSALS = {
  INVALID: [401, "Wrong email or password"],
  PENDING: [403, "Your request is still waiting for approval"],
  SUSPENDED: [403, "This account is suspended. Contact Nexora."],
} as const;

export const POST = route(async (req) => {
  const configError = getAdminConfigError();
  if (configError) {
    return NextResponse.json({ error: configError }, { status: 503 });
  }

  const body = await readJson<{ username?: unknown; password?: unknown }>(req);
  const username = typeof body.username === "string" ? body.username.trim().slice(0, 200) : "";
  const password = typeof body.password === "string" ? body.password.slice(0, 200) : "";

  if (
    isRateLimited(req, "login", 20, 10 * 60_000) ||
    isRateLimited(req, `login:${username.toLowerCase()}`, 8, 10 * 60_000)
  ) {
    return NextResponse.json({ error: "Too many attempts. Wait a few minutes." }, { status: 429 });
  }

  const result = await login(username, password);
  if (!result.ok) {
    const [status, error] = REFUSALS[result.reason];
    return NextResponse.json({ error }, { status });
  }
  const res = NextResponse.json({
    ok: true,
    next: result.role === "operator" && isHosted() ? "/platform" : "/dashboard",
  });
  setAuthCookie(res, result.token);
  return res;
});
