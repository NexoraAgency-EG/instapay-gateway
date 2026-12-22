import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { answerTelegramCallback, editTelegramMessageText } from "@/lib/telegram";
import { getOrCreateSettings, markSessionPaid, markSessionRejected } from "@/lib/sessions";

interface TelegramUpdate {
  callback_query?: {
    id: string;
    from?: { username?: string; first_name?: string };
    message?: { chat: { id: number | string }; message_id: number };
    data?: string;
  };
}

export async function POST(req: NextRequest) {
  const settings = await getOrCreateSettings();
  if (!settings.telegramBotToken) {
    return NextResponse.json({ ok: false, error: "Telegram bot not configured" }, { status: 400 });
  }

  const update = (await req.json()) as TelegramUpdate;
  const cq = update.callback_query;
  if (!cq?.data) {
    return NextResponse.json({ ok: true });
  }

  // Ensure callback came from the configured merchant chat
  if (
    settings.telegramChatId &&
    cq.message?.chat?.id &&
    String(cq.message.chat.id) !== String(settings.telegramChatId).trim()
  ) {
    await answerTelegramCallback(settings.telegramBotToken, cq.id, "Unauthorized chat");
    return NextResponse.json({ ok: true });
  }

  const [action, sessionId] = cq.data.split(":");
  if (!sessionId || (action !== "approve" && action !== "reject")) {
    await answerTelegramCallback(settings.telegramBotToken, cq.id, "Unknown action");
    return NextResponse.json({ ok: true });
  }

  const session = await prisma.paymentSession.findUnique({ where: { id: sessionId } });
  if (!session) {
    await answerTelegramCallback(settings.telegramBotToken, cq.id, "Session not found");
    return NextResponse.json({ ok: true });
  }

  const reviewer = cq.from?.username ? `@${cq.from.username}` : cq.from?.first_name || "Admin";

  if (action === "approve") {
    await markSessionPaid({
      sessionId,
      verificationMethod: "TELEGRAM",
      reviewNote: `Approved via Telegram by ${reviewer}`,
    });
    await answerTelegramCallback(settings.telegramBotToken, cq.id, "Payment approved!");
    if (cq.message) {
      await editTelegramMessageText(
        settings.telegramBotToken,
        cq.message.chat.id,
        cq.message.message_id,
        `✅ *Payment Approved*\nSession: \`${sessionId}\`\nBy: ${reviewer}`
      );
    }
  } else {
    await markSessionRejected({
      sessionId,
      reviewNote: `Rejected via Telegram by ${reviewer}`,
    });
    await answerTelegramCallback(settings.telegramBotToken, cq.id, "Payment rejected");
    if (cq.message) {
      await editTelegramMessageText(
        settings.telegramBotToken,
        cq.message.chat.id,
        cq.message.message_id,
        `❌ *Payment Rejected*\nSession: \`${sessionId}\`\nBy: ${reviewer}`
      );
    }
  }

  return NextResponse.json({ ok: true });
}
