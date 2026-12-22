import crypto from "node:crypto";
import { cookies } from "next/headers";
import { getAdminConfigError, safeEqual } from "./secrets";

const COOKIE_NAME = "ipg_admin_session";

function getSecret(): string {
  const configError = getAdminConfigError();
  if (configError) throw new Error(configError);
  return process.env.SESSION_SECRET || "local-dev-secret-change-in-production-32bytes";
}

export function sha256(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

export function signAdminToken(username: string): string {
  const expiresAt = Date.now() + 7 * 24 * 60 * 60 * 1000; // 7 days
  const payload = Buffer.from(JSON.stringify({ username, expiresAt })).toString("base64url");
  const sig = crypto.createHmac("sha256", getSecret()).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyAdminToken(token: string | undefined): { username: string } | null {
  if (!token || getAdminConfigError()) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto.createHmac("sha256", getSecret()).update(payload).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      username: string;
      expiresAt: number;
    };
    if (!parsed.username || Date.now() > parsed.expiresAt) return null;
    return { username: parsed.username };
  } catch {
    return null;
  }
}

export async function isAdminAuthenticated(): Promise<boolean> {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  return verifyAdminToken(token) !== null;
}

export function getAdminCookieName(): string {
  return COOKIE_NAME;
}

export function validateAdminCredentials(username: string, password: string): boolean {
  if (getAdminConfigError()) return false;
  const expectedUser = process.env.ADMIN_USERNAME || "admin";
  const expectedPass = process.env.ADMIN_PASSWORD || "admin1234";
  const userMatch = safeEqual(username, expectedUser);
  const passMatch = safeEqual(password, expectedPass);
  return userMatch && passMatch;
}
