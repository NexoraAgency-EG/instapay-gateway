import { piastersToEgp } from "./money";
import { telegramWebhookSecret } from "./secrets";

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
  reviewReason?: string | null;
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
    params.reviewReason ? `• *Why:* ${escapeMarkdown(params.reviewReason)}` : null,
  ].filter(Boolean);

  try {
    const res = await fetch(`https://api.telegram.org/bot${params.botToken}/sendMessage`, {
      method: "POST",
      signal: AbortSignal.timeout(8000),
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

export async function sendTelegramText(
  botToken: string,
  chatId: string,
  text: string
): Promise<boolean> {
  try {
    const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: "POST",
      signal: AbortSignal.timeout(8000),
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function registerTelegramWebhook(
  botToken: string,
  appUrl: string | undefined,
  merchantId: string
): Promise<string | null> {
  if (!appUrl?.startsWith("https://")) {
    return "Telegram buttons need APP_URL to be a public https:// address.";
  }
  try {
    const res = await fetch(`https://api.telegram.org/bot${botToken}/setWebhook`, {
      method: "POST",
      signal: AbortSignal.timeout(8000),
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        url: `${appUrl.replace(/\/+$/, "")}/api/webhooks/telegram/${merchantId}`,
        secret_token: telegramWebhookSecret(botToken),
        allowed_updates: ["callback_query"],
      }),
    });
    if (res.ok) return null;
    const body = (await res.json().catch(() => null)) as { description?: string } | null;
    return `Telegram rejected the webhook: ${body?.description || `HTTP ${res.status}`}`;
  } catch {
    return "Could not reach Telegram to register the webhook. Save settings again to retry.";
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
      signal: AbortSignal.timeout(8000),
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        callback_query_id: callbackQueryId,
        text,
        show_alert: false,
      }),
    });
  } catch {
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
      signal: AbortSignal.timeout(8000),
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        message_id: messageId,
        text,
        parse_mode: "Markdown",
      }),
    });
  } catch {
  }
}

function escapeMarkdown(value: string): string {
  return value.replace(/([_*`[\]])/g, "\\$1");
}
