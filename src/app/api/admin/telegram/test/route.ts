import { NextResponse } from "next/server";
import { getMerchantId } from "@/lib/auth";
import { HttpError, badRequest, readJson, route, textField, tooMany } from "@/lib/http";
import { getSettings } from "@/lib/merchants";
import { isLimited } from "@/lib/rate-limit";
import { sendTelegramTest } from "@/lib/telegram";

export const POST = route(async (req) => {
  const merchantId = await getMerchantId(req);
  if (!merchantId) throw new HttpError(401, "unauthorized", "Unauthorized");
  if (isLimited(`telegram-test:${merchantId}`, 10, 60_000)) throw tooMany();

  const body = await readJson<Record<string, unknown>>(req);
  const settings = await getSettings(merchantId);
  const typedToken = textField(body, "telegramBotToken", 200);
  const botToken = typedToken?.startsWith("••••") ? settings.telegramBotToken : typedToken;
  const chatId = textField(body, "telegramChatId", 100);
  if (!botToken || !chatId) throw badRequest("Enter the bot token and chat ID first");
  if (!/^\d+:[\w-]+$/.test(botToken)) throw badRequest("Telegram bot token is not valid");

  const problem = await sendTelegramTest(botToken, chatId, settings.merchantName);
  if (problem) throw badRequest(problem);
  return NextResponse.json({ ok: true });
});
