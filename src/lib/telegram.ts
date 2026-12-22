import { piastersToEgp } from "./money";

interface TelegramReviewParams {
  botToken: string;
  chatId: string;
  sessionId: string;
  title: string;
  orderRef?: string | null;
  payablePiasters: number;
  senderIpa?: string | null;
  transactionRef?: string | null;
  ocrSummary?: string | null;
}

export async function sendTelegramReviewNotification(
  params: TelegramReviewParams
): Promise<boolean> {
  const amount = piastersToEgp(params.payablePiasters).toFixed(2);
  const lines = [
    `💳 *New InstaPay Payment to Review*`,
    ``,
    `• *Session:* \`${params.sessionId}\``,
    params.orderRef ? `• *Order Ref:* \`${params.orderRef}\`` : null,
    `• *Item:* ${escapeMarkdown(params.title)}`,
    `• *Amount:* *${amount} EGP*`,
    params.senderIpa ? `• *Sender IPA:* \`${escapeMarkdown(params.senderIpa)}\`` : null,
    params.transactionRef ? `• *Transaction Ref:* \`${escapeMarkdown(params.transactionRef)}\`` : null,
    params.ocrSummary ? `• *OCR Match:* ${escapeMarkdown(params.ocrSummary)}` : null,
  ].filter(Boolean);

  try {
    const res = await fetch(`https://api.telegram.org/bot${params.botToken}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: params.chatId,
        text: lines.join("\n"),
        parse_mode: "Markdown",
        reply_markup: {
          inline_keyboard: [
            [
              { text: "✅ Approve Payment", callback_data: `approve:${params.sessionId}` },
              { text: "❌ Reject", callback_data: `reject:${params.sessionId}` },
            ],
          ],
        },
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function answerTelegramCallback(
  botToken: string,
  callbackQueryId: string,
  text: string
): Promise<void> {
  try {
    await fetch(`https://api.telegram.org/bot${botToken}/answerCallbackQuery`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        callback_query_id: callbackQueryId,
        text,
        show_alert: false,
      }),
    });
  } catch {
    // Non-fatal
  }
}

export async function editTelegramMessageText(
  botToken: string,
  chatId: string | number,
  messageId: number,
  text: string
): Promise<void> {
  try {
    await fetch(`https://api.telegram.org/bot${botToken}/editMessageText`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        message_id: messageId,
        text,
        parse_mode: "Markdown",
      }),
    });
  } catch {
    // Non-fatal
  }
}

function escapeMarkdown(value: string): string {
  return value.replace(/([_*`[\]])/g, "\\$1");
}
