import { prisma } from "./db";
import { amountReviewReason, isAllowedSender, parseSenderList } from "./auto-approve";
import { proveByBalance } from "./balance";
import { expireStaleSessions, getOrCreateSettings, markSessionPaid } from "./sessions";
import { parseIncomingPaymentMessage, type ParsedSmsPayment } from "./sms-parser";
import { sendTelegramReviewNotification } from "./telegram";
import { dispatchSessionWebhook } from "./webhooks";

/** Bank messages lag behind the transfer, so allow a little after expiry. */
const EXPIRY_GRACE_MS = 10 * 60 * 1000;
/** Tolerates clocks that differ between the phone and the server. */
const CLOCK_SKEW_MS = 2 * 60 * 1000;
/** A phone may be offline for a while; older messages need a person. */
const MAX_MESSAGE_AGE_MS = 24 * 60 * 60 * 1000;
/** The SMS and the app notification of one transfer arrive this close together. */
const ECHO_WINDOW_MS = 15 * 60 * 1000;

/** Apps whose notifications carry text written by anyone. Mirrors AppTrust.kt. */
const SHOWS_OTHERS_TEXT =
  /whatsapp|telegram|messag|\bsms\b|truecaller|viber|signal|discord|slack|skype|wechat|tencent|facebook|instagram|snapchat|\bmail|gmail|outlook|browser|chrome|firefox|opera|com\.microsoft\.appmanager|imoim|\bline\b/i;

export type MessageSource = "SMS" | "APP";

export interface IncomingMessage {
  /** SMS sender name, or the package name of the app that posted a notification. */
  sender: string;
  message: string;
  source: MessageSource;
  receivedAt?: Date;
  isSimulation?: boolean;
  device?: { id: string; smsSenders: string; appPackages: string };
  eventId?: string;
}

export interface IncomingResult {
  ok: true;
  status: string;
  parsed: ParsedSmsPayment | null;
  logId: string;
  sessionId?: string;
  autoApproved?: boolean;
  reviewReason?: string | null;
}

/**
 * Matches one bank message to an order and confirms it when that is safe.
 *
 * How far a message is trusted:
 * - A notification from a bank app the merchant chose is confirmed at any amount:
 *   Android itself reports which app posted it, so an SMS cannot imitate it.
 * - An SMS whose balance continues the last proven one is confirmed at any amount.
 * - Any other SMS from a chosen bank is confirmed only up to the merchant's limit.
 * - Everything else never confirms an order.
 */
export async function processIncomingPayment(input: IncomingMessage): Promise<IncomingResult> {
  const { sender, message, source, device, eventId } = input;

  if (eventId) {
    const seen = await prisma.incomingSmsLog.findUnique({ where: { eventId } });
    if (seen) return { ok: true, status: seen.status, parsed: null, logId: seen.id };
  }

  await expireStaleSessions();
  const settings = await getOrCreateSettings();
  const parsed = parseIncomingPaymentMessage(message, sender);

  const now = Date.now();
  const receivedAt = Math.min(input.receivedAt?.getTime() ?? now, now);
  const isTooOld = now - receivedAt > MAX_MESSAGE_AGE_MS;

  const record = async (
    logStatus: "MATCHED" | "UNMATCHED" | "DUPLICATE" | "IGNORED",
    notes: string,
    extra: { status?: string; sessionId?: string | null } = {}
  ): Promise<IncomingResult> => {
    const log = await prisma.incomingSmsLog.create({
      data: {
        sender,
        rawMessage: message,
        source,
        parsedAmountPiasters: parsed.amountPiasters,
        parsedBalancePiasters: parsed.balancePiasters,
        parsedRef: parsed.reference,
        parsedSenderIpa: parsed.senderIpa,
        matchedSessionId: extra.sessionId ?? null,
        status: logStatus,
        notes,
        deviceId: device?.id ?? null,
        eventId: eventId ?? null,
      },
    });
    return { ok: true, status: extra.status ?? logStatus, parsed, logId: log.id };
  };

  // A phone only speaks for the banks chosen on it; other forwarders use the
  // list in the dashboard settings.
  const allowed = device
    ? parseSenderList(source === "APP" ? device.appPackages : device.smsSenders, 100)
    : parseSenderList(settings.allowedSmsSenders);
  const isAllowed = isAllowedSender(sender, allowed);

  if (!parsed.isCredit || parsed.amountPiasters === null) {
    if (isAllowed && source === "SMS" && parsed.isDebit) await proveByBalance(sender, parsed);
    return record("IGNORED", parsed.isCredit ? "Could not extract EGP amount" : "Not a credit notification");
  }

  if (source === "APP" && SHOWS_OTHERS_TEXT.test(sender)) {
    return record("UNMATCHED", "Notifications of messaging, mail and browser apps are never trusted", {
      status: "UNTRUSTED_SENDER",
    });
  }

  if (!isAllowed && (allowed.length > 0 || device)) {
    return record("UNMATCHED", "Sender is not in the allowed bank senders list", {
      status: "UNTRUSTED_SENDER",
    });
  }

  // Checked for every genuine-looking message, matched or not, because each one
  // moves the balance that the next message has to continue.
  const isProven =
    (source === "APP" && isAllowed) || (isAllowed && (await proveByBalance(sender, parsed)));

  const sameTransfer = await findEarlierMessage(parsed, source, receivedAt);
  if (sameTransfer) {
    const session = sameTransfer.matchedSession;
    const canUpgrade =
      isProven &&
      settings.autoApproveOnSmsMatch &&
      session?.status === "UNDER_REVIEW" &&
      session.payablePiasters === parsed.amountPiasters;
    if (!canUpgrade) {
      return record("DUPLICATE", "Same transfer as an earlier message", {
        sessionId: sameTransfer.matchedSessionId,
      });
    }
  }

  const candidates = await prisma.paymentSession.findMany({
    where: {
      payablePiasters: parsed.amountPiasters,
      status: { in: ["PENDING", "UNDER_REVIEW", "EXPIRED"] },
      expiresAt: { gt: new Date(receivedAt - EXPIRY_GRACE_MS) },
      createdAt: { lt: new Date(receivedAt + CLOCK_SKEW_MS) },
      ...(sameTransfer?.matchedSessionId ? { id: sameTransfer.matchedSessionId } : {}),
    },
    orderBy: { createdAt: "desc" },
  });

  if (candidates.length === 0) {
    return record("UNMATCHED", "No active session found with matching payable amount");
  }

  let target = candidates[0];
  if (candidates.length > 1) {
    const refMatch = candidates.find(
      (c) =>
        (parsed.reference && c.transactionRef === parsed.reference) ||
        (parsed.senderIpa && c.senderIpa?.toLowerCase() === parsed.senderIpa.toLowerCase())
    );
    if (!refMatch) {
      return record(
        "UNMATCHED",
        `Ambiguous: ${candidates.length} open sessions share the same amount. Enable Unique Cents in settings.`,
        { status: "AMBIGUOUS" }
      );
    }
    target = refMatch;
  }

  let reviewReason: string | null = null;
  if (!settings.autoApproveOnSmsMatch) {
    reviewReason = "Bank message received. Waiting for manual confirmation.";
  } else if (isTooOld) {
    reviewReason = "The phone delivered this message more than a day late.";
  } else if (!isProven && allowed.length === 0) {
    reviewReason = "Add your bank to the allowed SMS senders to approve automatically.";
  } else if (!isProven) {
    reviewReason = amountReviewReason(parsed.amountPiasters, settings.maxAutoApprovePiasters);
  }

  let applied: boolean;
  if (reviewReason === null) {
    const result = await markSessionPaid({
      sessionId: target.id,
      verificationMethod: source === "APP" ? "APP_AUTO" : "SMS_AUTO",
      allowExpired: true,
      transactionRef: parsed.reference,
      senderIpa: parsed.senderIpa,
      reviewNote: input.isSimulation
        ? "Matched via SMS Simulator"
        : source === "APP"
        ? "Auto-matched via bank app notification"
        : isProven
        ? "Auto-matched via bank SMS, balance verified"
        : "Auto-matched via bank SMS",
    });
    applied = result.changed;
  } else {
    const { count } = await prisma.paymentSession.updateMany({
      where: { id: target.id, status: { in: ["PENDING", "UNDER_REVIEW", "EXPIRED"] } },
      data: {
        status: "UNDER_REVIEW",
        transactionRef: parsed.reference ?? target.transactionRef,
        senderIpa: parsed.senderIpa ?? target.senderIpa,
        reviewNote: reviewReason,
      },
    });
    applied = count > 0;
  }

  // Another message or a reviewer closed the session first: this money still
  // needs a human, so keep it visible as unmatched.
  if (!applied) {
    return record("UNMATCHED", `Session ${target.id} was closed before this message was applied`);
  }

  const result = await record(
    "MATCHED",
    reviewReason === null ? "Auto-approved session" : `Needs review: ${reviewReason}`,
    { sessionId: target.id }
  );

  if (reviewReason !== null) {
    await dispatchSessionWebhook(target.id, "payment.under_review");
    if (settings.telegramBotToken && settings.telegramChatId) {
      await sendTelegramReviewNotification({
        botToken: settings.telegramBotToken,
        chatId: settings.telegramChatId,
        sessionId: target.id,
        title: target.title,
        orderRef: target.orderRef,
        payablePiasters: target.payablePiasters,
        senderIpa: parsed.senderIpa ?? target.senderIpa,
        transactionRef: parsed.reference ?? target.transactionRef,
        reviewReason,
      });
    }
  }

  return { ...result, sessionId: target.id, autoApproved: reviewReason === null, reviewReason };
}

/**
 * Finds a message about the same transfer that already matched an order: the
 * same reference, or the same amount from the other channel moments ago when one
 * of the two carries no reference.
 */
async function findEarlierMessage(
  parsed: ParsedSmsPayment,
  source: MessageSource,
  receivedAt: number
) {
  if (parsed.reference) {
    const sameReference = await prisma.incomingSmsLog.findFirst({
      where: { parsedRef: parsed.reference, status: "MATCHED" },
      include: { matchedSession: true },
      orderBy: { createdAt: "desc" },
    });
    if (sameReference) return sameReference;
  }
  return prisma.incomingSmsLog.findFirst({
    where: {
      status: "MATCHED",
      source: source === "APP" ? "SMS" : "APP",
      parsedAmountPiasters: parsed.amountPiasters,
      createdAt: { gt: new Date(receivedAt - ECHO_WINDOW_MS) },
      ...(parsed.reference ? { parsedRef: null } : {}),
    },
    include: { matchedSession: true },
    orderBy: { createdAt: "desc" },
  });
}
