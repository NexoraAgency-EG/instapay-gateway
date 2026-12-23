import { localize } from "./messages";
import { piastersToEgp } from "./money";
import { telegramWebhookSecret } from "./secrets";

const OFFLINE = "Could not reach Telegram. Try again.";

/** Null on success, otherwise the reason. */
async function callTelegram(
  botToken: string,
  method: string,
  body: Record<string, unknown>
): Promise<string | null> {
  try {
    const res = await fetch(`https://api.telegram.org/bot${botToken}/${method}`, {
      method: "POST",
      signal: AbortSignal.timeout(8000),
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (res.ok) return null;
    const reply = (await res.json().catch(() => null)) as { description?: string } | null;
    return reply?.description || `HTTP ${res.status}`;
  } catch {
    return OFFLINE;
  }
}

export const escapeHtml = (value: string) =>
  value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

export async function sendTelegramReviewNotification(params: {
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
}): Promise<boolean> {
  const code = (label: string, value?: string | null) =>
    value ? `${label}: <code>${escapeHtml(value)}</code>` : null;
  const lines = [
    `💳 <b>دفعة محتاجة مراجعتك</b>`,
    ``,
    `المبلغ: <b>${piastersToEgp(params.payablePiasters).toFixed(2)} جنيه</b>`,
    `الأوردر: ${escapeHtml(params.title)}`,
    code("رقم الأوردر", params.orderRef),
    code("محوّل من", params.senderIpa),
    code("رقم العملية", params.transactionRef),
    params.ocrSummary ? `المبلغ في الإيصال: ${escapeHtml(params.ocrSummary)}` : null,
    params.reviewReason ? `السبب: ${escapeHtml(localize(params.reviewReason, "ar"))}` : null,
    ``,
    `شوف الفلوس في تطبيق البنك قبل ما توافق.`,
  ].filter((line) => line !== null);

  const error = await callTelegram(params.botToken, "sendMessage", {
    chat_id: params.chatId,
    text: lines.join("\n"),
    parse_mode: "HTML",
    reply_markup: {
      inline_keyboard: [
        [
          { text: "✅ الفلوس وصلت", callback_data: `approve:${params.sessionId}` },
          { text: "❌ ارفض", callback_data: `reject:${params.sessionId}` },
        ],
      ],
    },
  });
  return error === null;
}

export const sendTelegramText = (botToken: string, chatId: string, text: string) =>
  callTelegram(botToken, "sendMessage", { chat_id: chatId, text });

export async function sendTelegramTest(
  botToken: string,
  chatId: string,
  merchantName: string
): Promise<string | null> {
  const error = await sendTelegramText(
    botToken,
    chatId,
    `✅ البوت متوصل بـ${merchantName}.\nالعمليات اللي محتاجة مراجعتك هتوصلك هنا.`
  );
  if (error === null || error === OFFLINE) return error;
  if (/unauthorized|not found$/i.test(error) && !/chat not found/i.test(error)) {
    return "Telegram does not know this bot token. Copy it again from BotFather.";
  }
  if (/chat not found|blocked|initiate|kicked|not a member/i.test(error)) {
    return "The bot cannot write to this chat. Open the bot, press Start, and check the chat ID.";
  }
  return `Telegram refused the message: ${error}`;
}

export async function registerTelegramWebhook(
  botToken: string,
  appUrl: string | undefined,
  merchantId: string
): Promise<string | null> {
  if (!appUrl?.startsWith("https://")) {
    return "Telegram buttons need APP_URL to be a public https:// address.";
  }
  const error = await callTelegram(botToken, "setWebhook", {
    url: `${appUrl.replace(/\/+$/, "")}/api/webhooks/telegram/${merchantId}`,
    secret_token: telegramWebhookSecret(botToken),
    allowed_updates: ["callback_query"],
  });
  if (error === null) return null;
  return error === OFFLINE
    ? "Could not reach Telegram to register the webhook. Save settings again to retry."
    : `Telegram rejected the webhook: ${error}`;
}

export const answerTelegramCallback = (botToken: string, callbackQueryId: string, text: string) =>
  callTelegram(botToken, "answerCallbackQuery", { callback_query_id: callbackQueryId, text });

export const editTelegramMessage = (
  botToken: string,
  chatId: string | number,
  messageId: number,
  html: string
) =>
  callTelegram(botToken, "editMessageText", {
    chat_id: chatId,
    message_id: messageId,
    text: html,
    parse_mode: "HTML",
  });
