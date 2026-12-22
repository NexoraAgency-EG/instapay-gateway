import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { parseIncomingPaymentMessage } from "@/lib/sms-parser";
import { expireStaleSessions, getOrCreateSettings, markSessionPaid } from "@/lib/sessions";
import { safeEqual } from "@/lib/secrets";

export async function POST(req: NextRequest) {
  const settings = await getOrCreateSettings();

  // Accept secret via header or query string so Android SMS Forwarder / MacroDroid / Tasker work easily
  const providedSecret =
    req.headers.get("x-webhook-secret") ||
    req.nextUrl.searchParams.get("secret") ||
    "";

  const expected = settings.smsWebhookSecret || "";
  const validSecret = expected.length > 0 && safeEqual(providedSecret, expected);

  if (!validSecret) {
    return NextResponse.json({ error: "Invalid SMS webhook secret" }, { status: 401 });
  }

  const body = (await req.json()) as {
    sender?: string;
    message?: string;
    text?: string;
    body?: string;
    isSimulation?: boolean;
  };

  const sender = (body.sender || "BANK_SMS").trim();
  const rawMessage = (body.message || body.text || body.body || "").trim();

  if (!rawMessage) {
    return NextResponse.json({ error: "Missing 'message' or 'text' field" }, { status: 400 });
  }

  await expireStaleSessions();
  const parsed = parseIncomingPaymentMessage(rawMessage, sender);

  if (!parsed.isCredit || parsed.amountPiasters === null) {
    const log = await prisma.incomingSmsLog.create({
      data: {
        sender,
        rawMessage,
        parsedAmountPiasters: parsed.amountPiasters,
        parsedRef: parsed.reference,
        parsedSenderIpa: parsed.senderIpa,
        status: "IGNORED",
        notes: !parsed.isCredit ? "Not a credit notification" : "Could not extract EGP amount",
      },
    });
    return NextResponse.json({ ok: true, status: log.status, parsed, logId: log.id });
  }

  // Prevent duplicate transaction reference replay
  if (parsed.reference) {
    const existingDuplicate = await prisma.incomingSmsLog.findFirst({
      where: { parsedRef: parsed.reference, status: "MATCHED" },
    });
    if (existingDuplicate) {
      const log = await prisma.incomingSmsLog.create({
        data: {
          sender,
          rawMessage,
          parsedAmountPiasters: parsed.amountPiasters,
          parsedRef: parsed.reference,
          parsedSenderIpa: parsed.senderIpa,
          matchedSessionId: existingDuplicate.matchedSessionId,
          status: "DUPLICATE",
          notes: "Reference already matched to a paid session",
        },
      });
      return NextResponse.json({ ok: true, status: "DUPLICATE", parsed, logId: log.id });
    }
  }

  // Find candidate open sessions matching exact payable amount (in piasters)
  const candidates = await prisma.paymentSession.findMany({
    where: {
      payablePiasters: parsed.amountPiasters,
      status: { in: ["PENDING", "UNDER_REVIEW"] },
      expiresAt: { gt: new Date() },
    },
    orderBy: { createdAt: "desc" },
  });

  if (candidates.length === 0) {
    const log = await prisma.incomingSmsLog.create({
      data: {
        sender,
        rawMessage,
        parsedAmountPiasters: parsed.amountPiasters,
        parsedRef: parsed.reference,
        parsedSenderIpa: parsed.senderIpa,
        status: "UNMATCHED",
        notes: "No active session found with matching payable amount",
      },
    });
    return NextResponse.json({ ok: true, status: "UNMATCHED", parsed, logId: log.id });
  }

  // Prefer a session whose transactionRef or senderIpa also matches, otherwise take most recent if unambiguous
  let target = candidates[0];
  if (candidates.length > 1) {
    const refMatch = candidates.find(
      (c) =>
        (parsed.reference && c.transactionRef === parsed.reference) ||
        (parsed.senderIpa && c.senderIpa?.toLowerCase() === parsed.senderIpa.toLowerCase())
    );
    if (!refMatch) {
      const log = await prisma.incomingSmsLog.create({
        data: {
          sender,
          rawMessage,
          parsedAmountPiasters: parsed.amountPiasters,
          parsedRef: parsed.reference,
          parsedSenderIpa: parsed.senderIpa,
          status: "UNMATCHED",
          notes: `Ambiguous: ${candidates.length} open sessions share the same amount. Enable Unique Cents in settings.`,
        },
      });
      return NextResponse.json({ ok: true, status: "AMBIGUOUS", parsed, logId: log.id });
    }
    target = refMatch;
  }

  let applied: boolean;
  if (settings.autoApproveOnSmsMatch) {
    const result = await markSessionPaid({
      sessionId: target.id,
      verificationMethod: "SMS_AUTO",
      transactionRef: parsed.reference,
      senderIpa: parsed.senderIpa,
      reviewNote: body.isSimulation ? "Matched via SMS Simulator" : "Auto-matched via Bank SMS Webhook",
    });
    applied = result.changed;
  } else {
    const { count } = await prisma.paymentSession.updateMany({
      where: { id: target.id, status: { in: ["PENDING", "UNDER_REVIEW"] } },
      data: {
        status: "UNDER_REVIEW",
        transactionRef: parsed.reference ?? target.transactionRef,
        senderIpa: parsed.senderIpa ?? target.senderIpa,
        reviewNote: "SMS received — waiting manual confirmation",
      },
    });
    applied = count > 0;
  }

  // Another message or a reviewer closed the session first: this money still
  // needs a human, so keep it visible as unmatched.
  if (!applied) {
    const log = await prisma.incomingSmsLog.create({
      data: {
        sender,
        rawMessage,
        parsedAmountPiasters: parsed.amountPiasters,
        parsedRef: parsed.reference,
        parsedSenderIpa: parsed.senderIpa,
        status: "UNMATCHED",
        notes: `Session ${target.id} was closed before this message was applied`,
      },
    });
    return NextResponse.json({ ok: true, status: "UNMATCHED", parsed, logId: log.id });
  }

  const log = await prisma.incomingSmsLog.create({
    data: {
      sender,
      rawMessage,
      parsedAmountPiasters: parsed.amountPiasters,
      parsedRef: parsed.reference,
      parsedSenderIpa: parsed.senderIpa,
      matchedSessionId: target.id,
      status: "MATCHED",
      notes: settings.autoApproveOnSmsMatch ? "Auto-approved session" : "Marked for review",
    },
  });

  return NextResponse.json({
    ok: true,
    status: "MATCHED",
    sessionId: target.id,
    autoApproved: settings.autoApproveOnSmsMatch,
    parsed,
    logId: log.id,
  });
}
