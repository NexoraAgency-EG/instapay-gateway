import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { piastersToEgp } from "@/lib/money";
import { generateInstaPayQrDataUrl } from "@/lib/qr";
import { extractReceiptWithOcr } from "@/lib/ocr";
import { sendTelegramReviewNotification } from "@/lib/telegram";
import { dispatchSessionWebhook } from "@/lib/webhooks";
import { amountReviewReason } from "@/lib/auto-approve";
import { getActiveSettings } from "@/lib/merchants";
import { HttpError, badRequest, readBody, readJson, route, textField, tooMany } from "@/lib/http";
import { withLock } from "@/lib/lock";
import { isRateLimited } from "@/lib/rate-limit";
import { deleteReceipt, readReceiptImage, saveReceipt } from "@/lib/receipts";
import { expireStaleSessions, markSessionPaid } from "@/lib/sessions";

const MAX_UPLOAD_BYTES = 6 * 1024 * 1024;

export const GET = route<{ params: Promise<{ id: string }> }>(async (_req, context) => {
  await expireStaleSessions();
  const { id } = await context.params;
  const session = await prisma.paymentSession.findUnique({ where: { id } });
  const settings = session ? await getActiveSettings(session.merchantId) : null;
  if (!session || !settings) {
    return NextResponse.json({ error: "Payment session not found" }, { status: 404 });
  }

  const effectiveInstapayLink = session.instapayLink || settings.instapayLink || null;
  const qrDataUrl = await generateInstaPayQrDataUrl({
    ipaAddress: settings.ipaAddress,
    instapayLink: effectiveInstapayLink,
  });

  return NextResponse.json({
    session: {
      id: session.id,
      orderRef: session.orderRef,
      title: session.title,
      description: session.description,
      instapayLink: session.instapayLink,
      amount: piastersToEgp(session.amountPiasters),
      payableAmount: piastersToEgp(session.payablePiasters),
      uniqueSuffixPiasters: session.uniqueSuffixPiasters,
      currency: session.currency,
      status: session.status,
      verificationMethod: session.verificationMethod,
      senderIpa: session.senderIpa,
      transactionRef: session.transactionRef,
      hasReceipt: Boolean(session.receiptImageName),
      successUrl: session.successUrl,
      cancelUrl: session.cancelUrl,
      expiresAt: session.expiresAt.toISOString(),
      paidAt: session.paidAt?.toISOString() ?? null,
    },
    merchant: {
      merchantName: settings.merchantName,
      ipaAddress: settings.ipaAddress,
      instapayLink: effectiveInstapayLink,
      brandColor: settings.brandColor,
      verificationMode: settings.verificationMode,
      qrDataUrl,
    },
  });
});

export const POST = route<{ params: Promise<{ id: string }> }>(async (req, context) => {
  if (isRateLimited(req, "receipt", 10, 60_000)) {
    throw tooMany();
  }
  const { id } = await context.params;
  return withLock(`checkout:${id}`, () => submitProof(req, id));
});

async function submitProof(req: NextRequest, id: string) {
  await expireStaleSessions();
  const session = await prisma.paymentSession.findUnique({ where: { id } });
  const settings = session ? await getActiveSettings(session.merchantId) : null;
  if (!session || !settings) {
    return NextResponse.json({ error: "Payment session not found" }, { status: 404 });
  }
  if (session.status === "PAID") {
    return NextResponse.json({ status: "PAID", message: "Payment already confirmed" });
  }
  if (session.status === "EXPIRED" || session.status === "CANCELLED") {
    throw new HttpError(409, "closed", "This payment link is closed");
  }

  let senderIpa: string | null = null;
  let transactionRef: string | null = null;
  let receiptImageName: string | null = session.receiptImageName;
  let ocrResultJson: string | null = session.ocrExtractedJson;
  let ocrSummary: string | null = null;
  let ocrAutoMatched = false;

  const contentType = req.headers.get("content-type") || "";
  if (contentType.includes("multipart/form-data")) {
    const upload = Buffer.from(await readBody(req, MAX_UPLOAD_BYTES));
    const formData = await new Response(upload, { headers: { "Content-Type": contentType } })
      .formData()
      .catch(() => {
        throw badRequest("Could not read the form");
      });
    const fields = Object.fromEntries(formData);
    senderIpa = textField(fields, "senderIpa", 100) ?? null;
    transactionRef = textField(fields, "transactionRef", 100) ?? null;
    const file = formData.get("receipt");

    if (file instanceof File && file.size > 0) {
      const { buffer, type } = await readReceiptImage(file);
      receiptImageName = await saveReceipt(session.id, buffer, type);
      if (session.receiptImageName) await deleteReceipt(session.receiptImageName);

      if (settings.ocrProvider !== "NONE" && settings.ocrApiKey) {
        const ocr = await extractReceiptWithOcr({
          provider: settings.ocrProvider,
          apiKey: settings.ocrApiKey,
          imageBase64: buffer.toString("base64"),
          mimeType: type,
          expectedPayablePiasters: session.payablePiasters,
        });
        if (ocr) {
          ocrResultJson = JSON.stringify(ocr);
          if (!transactionRef && ocr.extractedRef) {
            transactionRef = ocr.extractedRef;
          }
          if (!senderIpa && ocr.extractedSenderIpa) {
            senderIpa = ocr.extractedSenderIpa;
          }
          ocrSummary = ocr.extractedAmountPiasters
            ? `${piastersToEgp(ocr.extractedAmountPiasters).toFixed(2)} جنيه (${
                ocr.amountMatchesExpected ? "مطابق" : "مختلف عن المطلوب"
              })`
            : ocr.error || "Could not read amount";
          ocrAutoMatched =
            settings.autoApproveOnOcrMatch &&
            ocr.amountMatchesExpected &&
            ocr.extractedRef !== null &&
            amountReviewReason(session.payablePiasters, settings.maxAutoApprovePiasters) === null &&
            (await prisma.paymentSession.count({
              where: {
                merchantId: session.merchantId,
                transactionRef: ocr.extractedRef,
                status: "PAID",
              },
            })) === 0;
          if (ocrAutoMatched) transactionRef = ocr.extractedRef;
        }
      }
    }
  } else {
    const body = await readJson(req);
    senderIpa = textField(body, "senderIpa", 100) ?? null;
    transactionRef = textField(body, "transactionRef", 100) ?? null;
  }

  if (!senderIpa && !transactionRef && !receiptImageName) {
    return NextResponse.json(
      { error: "Please provide a transaction reference, sender IPA, or receipt screenshot" },
      { status: 400 }
    );
  }

  const isRepeat =
    session.status === "UNDER_REVIEW" &&
    receiptImageName === session.receiptImageName &&
    (senderIpa ?? session.senderIpa) === session.senderIpa &&
    (transactionRef ?? session.transactionRef) === session.transactionRef;
  if (isRepeat) {
    return NextResponse.json({ status: session.status, message: "Already submitted" });
  }

  if (ocrAutoMatched) {
    await prisma.paymentSession.updateMany({
      where: { id: session.id, status: { not: "PAID" } },
      data: {
        senderIpa: senderIpa ?? session.senderIpa,
        transactionRef: transactionRef ?? session.transactionRef,
        receiptImageName,
        ocrExtractedJson: ocrResultJson,
      },
    });
    const paid = await markSessionPaid({
      merchantId: session.merchantId,
      sessionId: session.id,
      verificationMethod: "RECEIPT_OCR",
      transactionRef,
      senderIpa,
      reviewNote: "Auto-verified via Receipt OCR",
    });
    if (paid.session.status === "PAID") {
      return NextResponse.json({ status: "PAID", message: "Verified automatically via OCR" });
    }
  }

  // The payment may have been confirmed or closed while the receipt was being
  // read; never pull such a session back into review.
  const { count } = await prisma.paymentSession.updateMany({
    where: { id: session.id, status: { in: ["PENDING", "UNDER_REVIEW", "REJECTED"] } },
    data: {
      status: "UNDER_REVIEW",
      senderIpa: senderIpa ?? session.senderIpa,
      transactionRef: transactionRef ?? session.transactionRef,
      receiptImageName,
      ocrExtractedJson: ocrResultJson,
    },
  });
  const updated = await prisma.paymentSession.findUniqueOrThrow({ where: { id: session.id } });
  if (count === 0) {
    return NextResponse.json({ status: updated.status, message: "Session is already closed" });
  }

  await dispatchSessionWebhook(updated.id, "payment.under_review");

  if (settings.telegramBotToken && settings.telegramChatId) {
    await sendTelegramReviewNotification({
      botToken: settings.telegramBotToken,
      chatId: settings.telegramChatId,
      sessionId: updated.id,
      title: updated.title,
      orderRef: updated.orderRef,
      payablePiasters: updated.payablePiasters,
      senderIpa: updated.senderIpa,
      transactionRef: updated.transactionRef,
      ocrSummary,
    });
  }

  return NextResponse.json({
    status: updated.status,
    message: "Submitted for verification",
  });
}
