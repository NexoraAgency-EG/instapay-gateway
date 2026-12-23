import { NextResponse } from "next/server";
import { readJson, route } from "@/lib/http";
import { createMerchant, normalizeEmail, notifyOperator, passwordProblem } from "@/lib/merchants";
import { isHosted } from "@/lib/mode";
import { isLimited, isRateLimited } from "@/lib/rate-limit";

const text = (value: unknown, max: number) =>
  typeof value === "string" ? value.trim().slice(0, max) : "";

export const POST = route(async (req) => {
  if (!isHosted()) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (isRateLimited(req, "signup", 5, 60 * 60_000) || isLimited("signup", 200, 24 * 60 * 60_000)) {
    return NextResponse.json({ code: "BUSY" }, { status: 429 });
  }

  const body = await readJson(req);
  const name = text(body.name, 100);
  const contactName = text(body.contactName, 100);
  const phone = text(body.phone, 30);
  const email = normalizeEmail(body.email);
  if (!name || !contactName || !/^\+?[\d\s()-]{8,30}$/.test(phone) || !email) {
    return NextResponse.json({ code: "INVALID" }, { status: 400 });
  }
  if (passwordProblem(body.password)) {
    return NextResponse.json({ code: "PASSWORD" }, { status: 400 });
  }

  try {
    await createMerchant({
      name,
      contactName,
      phone,
      about: text(body.about, 1000),
      status: "PENDING",
      login: { email, password: body.password as string },
    });
    await notifyOperator(`🆕 طلب حساب جديد: ${name}\n${contactName}\n${phone}\n${email}\nوافق عليه من لوحة الإدارة.`);
  } catch (err) {
    if ((err as { code?: string }).code !== "P2002") throw err;
  }
  return NextResponse.json({ ok: true }, { status: 201 });
});
