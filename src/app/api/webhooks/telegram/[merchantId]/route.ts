import { NextResponse } from "next/server";
import { readJson, route } from "@/lib/http";
import { prisma } from "@/lib/db";
import { answerTelegramCallback, editTelegramMessageText } from "@/lib/telegram";
import { getActiveSettings } from "@/lib/merchants";
import { markSessionPaid, markSessionRejected } from "@/lib/sessions";
import { safeEqual, telegramWebhookSecret } from "@/lib/secrets";

interface TelegramUpdate {
  callback_query?: {
    id: string;
    from?: { username?: string; first_name?: string };
    message?: { chat: { id: number | string }; message_id: number };
    data?: string;
  };
}

export const POST = route<{ params: Promise<{ merchantId: string }> }>(async (req, context) => {
  const { merchantId } = await context.params;
  const settings = await getActiveSettings(merchantId);
  if (!settings?.telegramBotToken || !settings.telegramChatId?.trim()) {
    return NextResponse.json({ ok: false, error: "Telegram bot not configured" }, { status: 400 });
  }

  // Only Telegram knows this secret (registered through setWebhook). Without the
  // check, a customer could approve their own order using the id in its URL.
  const providedSecret = req.headers.get("x-telegram-bot-api-secret-token") || "";
  if (!safeEqual(providedSecret, telegramWebhookSecret(settings.telegramBotToken))) {
    return NextResponse.json({ ok: false, error: "Invalid Telegram secret token" }, { status: 401 });
  }

  const update = await readJson<TelegramUpdate>(req);
  const cq = update.callback_query;
  if (!cq?.data) {
    return NextResponse.json({ ok: true });
  }

  if (String(cq.message?.chat?.id ?? "") !== settings.telegramChatId.trim()) {
    await answerTelegramCallback(settings.telegramBotToken, cq.id, "Unauthorized chat");
    return NextResponse.json({ ok: true });
  }

  const [action, sessionId] = cq.data.split(":");
  if (!sessionId || (action !== "approve" && action !== "reject")) {
    await answerTelegramCallback(settings.telegramBotToken, cq.id, "Unknown action");
    return NextResponse.json({ ok: true });
  }

  const session = await prisma.paymentSession.findFirst({
    where: { id: sessionId, merchantId },
  });
  if (!session) {
    await answerTelegramCallback(settings.telegramBotToken, cq.id, "Session not found");
    return NextResponse.json({ ok: true });
  }

  const reviewer = cq.from?.username ? `@${cq.from.username}` : cq.from?.first_name || "Admin";

  if (action === "approve") {
    const { changed } = await markSessionPaid({
      merchantId,
      sessionId,
      verificationMethod: "TELEGRAM",
      reviewNote: `Approved via Telegram by ${reviewer}`,
    });
    await answerTelegramCallback(
      settings.telegramBotToken,
      cq.id,
      changed ? "Payment approved!" : "Payment was already confirmed"
    );
    if (changed && cq.message) {
      await editTelegramMessageText(
        settings.telegramBotToken,
        cq.message.chat.id,
        cq.message.message_id,
        `✅ *Payment Approved*\nSession: \`${sessionId}\`\nBy: ${reviewer}`
      );
    }
  } else {
    const { changed } = await markSessionRejected({
      merchantId,
      sessionId,
      reviewNote: `Rejected via Telegram by ${reviewer}`,
    });
    await answerTelegramCallback(
      settings.telegramBotToken,
      cq.id,
      changed ? "Payment rejected" : "Already paid, cannot reject"
    );
    if (changed && cq.message) {
      await editTelegramMessageText(
        settings.telegramBotToken,
        cq.message.chat.id,
        cq.message.message_id,
        `❌ *Payment Rejected*\nSession: \`${sessionId}\`\nBy: ${reviewer}`
      );
    }
  }

  return NextResponse.json({ ok: true });
});
