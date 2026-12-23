import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { piastersToEgp } from "@/lib/money";
import { generateInstaPayQrDataUrl } from "@/lib/qr";
import { extractReceiptWithOcr } from "@/lib/ocr";
import { sendTelegramReviewNotification } from "@/lib/telegram";
import { dispatchSessionWebhook } from "@/lib/webhooks";
import { amountReviewReason } from "@/lib/auto-approve";
import { expireStaleSessions, getOrCreateSettings, markSessionPaid } from "@/lib/sessions";

const UPLOADS_DIR = path.join(process.cwd(), "data", "uploads");

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  await expireStaleSessions();
  const { id } = await context.params;
  const [session, settings] = await Promise.all([
    prisma.paymentSession.findUnique({ where: { id } }),
    getOrCreateSettings(),
  ]);

  if (!session) {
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
      customerName: session.customerName,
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
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  await expireStaleSessions();
  const { id } = await context.params;
  const [session, settings] = await Promise.all([
    prisma.paymentSession.findUnique({ where: { id } }),
    getOrCreateSettings(),
  ]);

  if (!session) {
    return NextResponse.json({ error: "Payment session not found" }, { status: 404 });
  }
  if (session.status === "PAID") {
    return NextResponse.json({ status: "PAID", message: "Payment already confirmed" });
  }
  if (session.status === "EXPIRED" || session.status === "CANCELLED") {
    return NextResponse.json({ error: `Session is ${session.status.toLowerCase()}` }, { status: 400 });
  }

  let senderIpa: string | null = null;
  let transactionRef: string | null = null;
  let receiptImageName: string | null = session.receiptImageName;
  let ocrResultJson: string | null = session.ocrExtractedJson;
  let ocrSummary: string | null = null;
  let ocrAutoMatched = false;

  const contentType = req.headers.get("content-type") || "";
  if (contentType.includes("multipart/form-data")) {
    const formData = await req.formData();
    senderIpa = (formData.get("senderIpa") as string | null)?.trim() || null;
    transactionRef = (formData.get("transactionRef") as string | null)?.trim() || null;
    const file = formData.get("receipt") as File | null;

    if (file && file.size > 0) {
      if (file.size > 5 * 1024 * 1024) {
        return NextResponse.json({ error: "Receipt image must be under 5MB" }, { status: 400 });
      }
      const allowedTypes = ["image/png", "image/jpeg", "image/jpg", "image/webp"];
      if (!allowedTypes.includes(file.type)) {
        return NextResponse.json({ error: "Only PNG, JPG, or WEBP receipts are allowed" }, { status: 400 });
      }

      const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
      const safeName = `${session.id}_${crypto.randomBytes(4).toString("hex")}.${ext}`;
      await fs.mkdir(UPLOADS_DIR, { recursive: true });
      const buffer = Buffer.from(await file.arrayBuffer());
      await fs.writeFile(path.join(UPLOADS_DIR, safeName), buffer);
      receiptImageName = safeName;

      if (settings.ocrProvider !== "NONE" && settings.ocrApiKey) {
        const ocr = await extractReceiptWithOcr({
          provider: settings.ocrProvider,
          apiKey: settings.ocrApiKey,
          imageBase64: buffer.toString("base64"),
          mimeType: file.type,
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
            ? `${piastersToEgp(ocr.extractedAmountPiasters).toFixed(2)} EGP (${
                ocr.amountMatchesExpected ? "Matches" : "Mismatch"
              })`
            : ocr.error || "Could not read amount";
          // A receipt confirms one order only, so it must carry a reference that
          // no paid order already used.
          ocrAutoMatched =
            settings.autoApproveOnOcrMatch &&
            ocr.amountMatchesExpected &&
            ocr.extractedRef !== null &&
            amountReviewReason(session.payablePiasters, settings.maxAutoApprovePiasters) === null &&
            (await prisma.paymentSession.count({
              where: { transactionRef: ocr.extractedRef, status: "PAID" },
            })) === 0;
          if (ocrAutoMatched) transactionRef = ocr.extractedRef;
        }
      }
    }
  } else {
    const body = (await req.json()) as { senderIpa?: string; transactionRef?: string };
    senderIpa = body.senderIpa?.trim() || null;
    transactionRef = body.transactionRef?.trim() || null;
  }

  if (!senderIpa && !transactionRef && !receiptImageName) {
    return NextResponse.json(
      { error: "Please provide a transaction reference, sender IPA, or receipt screenshot" },
      { status: 400 }
    );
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
