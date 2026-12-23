import { NextRequest, NextResponse } from "next/server";

const isDev = process.env.NODE_ENV !== "production";
const COOKIE_ROUTES = /^\/api\/(admin|platform|signup)(\/|$)/;

const contentPolicy = (nonce: string) =>
  [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    `connect-src 'self'${isDev ? " ws:" : ""}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const fetchSite = req.headers.get("sec-fetch-site");
  if (
    COOKIE_ROUTES.test(pathname) &&
    !["GET", "HEAD"].includes(req.method) &&
    fetchSite &&
    !["same-origin", "none"].includes(fetchSite)
  ) {
    return NextResponse.json({ error: "Request came from another site" }, { status: 403 });
  }

  const nonce = btoa(crypto.randomUUID());
  const policy = pathname.startsWith("/api/")
    ? "default-src 'none'; frame-ancestors 'none'"
    : contentPolicy(nonce);
  const headers = new Headers(req.headers);
  headers.set("content-security-policy", policy);
  headers.set("x-nonce", nonce);

  const res = NextResponse.next({ request: { headers } });
  res.headers.set("Content-Security-Policy", policy);
  res.headers.set("X-Content-Type-Options", "nosniff");
  res.headers.set("X-Frame-Options", "DENY");
  res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  res.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=()");
  if (process.env.APP_URL?.startsWith("https://")) {
    res.headers.set("Strict-Transport-Security", "max-age=31536000");
  }
  if (pathname.startsWith("/api/") && !res.headers.has("Cache-Control")) {
    res.headers.set("Cache-Control", "no-store");
  }
  return res;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|logos/|button\\.js|icon|openapi\\.json).*)"],
};
