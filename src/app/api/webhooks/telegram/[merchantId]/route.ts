import { NextResponse } from "next/server";
import { readJson, route } from "@/lib/http";
import { prisma } from "@/lib/db";
import { answerTelegramCallback, editTelegramMessage, escapeHtml } from "@/lib/telegram";
import { piastersToEgp } from "@/lib/money";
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
    await answerTelegramCallback(settings.telegramBotToken, cq.id, "المحادثة دي مش مسموح لها توافق");
    return NextResponse.json({ ok: true });
  }

  const [action, sessionId] = cq.data.split(":");
  if (!sessionId || (action !== "approve" && action !== "reject")) {
    await answerTelegramCallback(settings.telegramBotToken, cq.id, "الزرار ده مش معروف");
    return NextResponse.json({ ok: true });
  }

  const session = await prisma.paymentSession.findFirst({
    where: { id: sessionId, merchantId },
  });
  if (!session) {
    await answerTelegramCallback(settings.telegramBotToken, cq.id, "العملية دي مش موجودة");
    return NextResponse.json({ ok: true });
  }

  const reviewer = cq.from?.username ? `@${cq.from.username}` : cq.from?.first_name || "المراجع";

  const isApproval = action === "approve";
  const { changed } = isApproval
    ? await markSessionPaid({
        merchantId,
        sessionId,
        verificationMethod: "TELEGRAM",
        reviewNote: `Approved via Telegram by ${reviewer}`,
      })
    : await markSessionRejected({
        merchantId,
        sessionId,
        reviewNote: `Rejected via Telegram by ${reviewer}`,
      });
  const { status } = await prisma.paymentSession.findUniqueOrThrow({ where: { id: sessionId } });

  const result = changed
    ? isApproval ? "✅ الدفع اتأكد" : "❌ العملية اترفضت"
    : status === "PAID" ? "✅ العملية دي متأكدة من قبل كده" : "العملية دي مقفولة";
  await answerTelegramCallback(settings.telegramBotToken, cq.id, result);
  if (cq.message) {
    const lines = [
      `<b>${result}</b>`,
      `المبلغ: ${piastersToEgp(session.payablePiasters).toFixed(2)} جنيه`,
      `الأوردر: ${escapeHtml(session.title)}`,
      session.orderRef ? `رقم الأوردر: <code>${escapeHtml(session.orderRef)}</code>` : null,
      changed ? `بواسطة: ${escapeHtml(reviewer)}` : null,
    ];
    await editTelegramMessage(
      settings.telegramBotToken,
      cq.message.chat.id,
      cq.message.message_id,
      lines.filter((line) => line !== null).join("\n")
    );
  }

  return NextResponse.json({ ok: true });
});
