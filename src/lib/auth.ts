import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import type { NextRequest, NextResponse } from "next/server";
import { prisma } from "./db";
import { sha256 } from "./hash";
import { ensureDefaultMerchant, normalizeEmail } from "./merchants";
import { DEFAULT_MERCHANT_ID, isHosted } from "./mode";
import { getAdminConfigError, safeEqual } from "./secrets";

const COOKIE_NAME = "ipg_admin_session";
const SESSION_MS = 7 * 24 * 60 * 60 * 1000;

export { sha256 };

export type Auth =
  | { role: "operator"; merchantId: string | null }
  | { role: "merchant"; merchantId: string; userId: string };

interface TokenPayload {
  role: Auth["role"];
  sub: string;
  version: string;
  merchantId: string | null;
  expiresAt: number;
}

function getSecret(): string {
  const configError = getAdminConfigError();
  if (configError) throw new Error(configError);
  return process.env.SESSION_SECRET || "local-dev-secret-change-in-production-32bytes";
}

const adminUsername = () => process.env.ADMIN_USERNAME || "admin";
const adminPassword = () => process.env.ADMIN_PASSWORD || "admin1234";
const operatorVersion = () =>
  crypto.createHmac("sha256", getSecret()).update(`operator:${adminPassword()}`).digest("hex").slice(0, 32);

function signToken(payload: TokenPayload): string {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto.createHmac("sha256", getSecret()).update(body).digest("base64url");
  return `${body}.${sig}`;
}

function readToken(token: string | undefined): TokenPayload | null {
  if (!token || getAdminConfigError()) return null;
  const [body, sig, extra] = token.split(".");
  if (!body || !sig || extra !== undefined) return null;
  const expected = crypto.createHmac("sha256", getSecret()).update(body).digest("base64url");
  if (!safeEqual(sig, expected)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as TokenPayload;
    return parsed.version && Date.now() < parsed.expiresAt ? parsed : null;
  } catch {
    return null;
  }
}

export async function getAuth(req: NextRequest): Promise<Auth | null> {
  const token = readToken(req.cookies.get(COOKIE_NAME)?.value);
  if (!token) return null;

  if (token.role === "operator") {
    if (!safeEqual(token.version, operatorVersion())) return null;
    if (!isHosted()) {
      await ensureDefaultMerchant();
      return { role: "operator", merchantId: DEFAULT_MERCHANT_ID };
    }
    const merchant = token.merchantId
      ? await prisma.merchant.findUnique({ where: { id: token.merchantId } })
      : null;
    return { role: "operator", merchantId: merchant?.id ?? null };
  }

  const user = await prisma.user.findUnique({
    where: { id: token.sub },
    include: { merchant: true },
  });
  if (!user || String(user.tokenVersion) !== token.version) return null;
  if (user.merchant.status !== "ACTIVE") return null;
  return { role: "merchant", merchantId: user.merchantId, userId: user.id };
}

export async function getMerchantId(req: NextRequest): Promise<string | null> {
  return (await getAuth(req))?.merchantId ?? null;
}

export async function isOperator(req: NextRequest): Promise<boolean> {
  return isHosted() && (await getAuth(req))?.role === "operator";
}

export function setAuthCookie(res: NextResponse, token: string): void {
  res.cookies.set(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.APP_URL?.startsWith("https://") ?? false,
    path: "/",
    maxAge: SESSION_MS / 1000,
  });
}

export function clearAuthCookie(res: NextResponse): void {
  res.cookies.delete(COOKIE_NAME);
}

export const operatorToken = (merchantId: string | null = null) =>
  signToken({
    role: "operator",
    sub: "",
    version: operatorVersion(),
    merchantId,
    expiresAt: Date.now() + SESSION_MS,
  });

export const userToken = (user: { id: string; tokenVersion: number }) =>
  signToken({
    role: "merchant",
    sub: user.id,
    version: String(user.tokenVersion),
    merchantId: null,
    expiresAt: Date.now() + SESSION_MS,
  });

const NO_USER_HASH = bcrypt.hashSync(crypto.randomBytes(16).toString("hex"), 12);

export type LoginResult =
  | { ok: true; role: Auth["role"]; token: string }
  | { ok: false; reason: "INVALID" | "PENDING" | "SUSPENDED" };

export async function login(username: string, password: string): Promise<LoginResult> {
  if (getAdminConfigError()) return { ok: false, reason: "INVALID" };
  const isAdminName = safeEqual(username, adminUsername());
  if (safeEqual(password, adminPassword()) && isAdminName) {
    return { ok: true, role: "operator", token: operatorToken() };
  }

  const email = normalizeEmail(username);
  const user = email
    ? await prisma.user.findUnique({ where: { email }, include: { merchant: true } })
    : null;
  const matches = await bcrypt.compare(password, user?.passwordHash ?? NO_USER_HASH);
  if (!user || !matches) return { ok: false, reason: "INVALID" };
  if (user.merchant.status === "PENDING") return { ok: false, reason: "PENDING" };
  if (user.merchant.status !== "ACTIVE") return { ok: false, reason: "SUSPENDED" };

  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  return { ok: true, role: "merchant", token: userToken(user) };
}
