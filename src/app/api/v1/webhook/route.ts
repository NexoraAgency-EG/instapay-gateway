import { NextResponse } from "next/server";
import { requireApiKey } from "@/lib/api-auth";
import { prisma } from "@/lib/db";
import { badRequest, readJson, route, textField } from "@/lib/http";
import { getSettings } from "@/lib/merchants";
import { webhookUrlProblem } from "@/lib/outbound";

export const PUT = route(async (req) => {
  const apiKey = await requireApiKey(req);
  const url = textField(await readJson(req), "url", 500) ?? "";
  const problem = webhookUrlProblem(url);
  if (problem) throw badRequest(problem);
  await prisma.apiKey.update({ where: { id: apiKey.id }, data: { webhookUrl: url } });
  const { merchantName } = await getSettings(apiKey.merchantId);
  return NextResponse.json({ ok: true, merchantName, webhookSecret: apiKey.webhookSecret });
});
