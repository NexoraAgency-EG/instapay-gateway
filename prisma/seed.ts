import { PrismaClient } from "@prisma/client";
import crypto from "node:crypto";
import { generateSmsWebhookSecret } from "../src/lib/secrets";

const prisma = new PrismaClient();

function sha256(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

const merchantId = "default";

async function main() {
  if (process.env.GATEWAY_MODE === "hosted") {
    throw new Error("Demo data is for a single installation, not for GATEWAY_MODE=hosted.");
  }
  const merchantName = process.env.DEFAULT_MERCHANT_NAME || "NileCraft Store";
  const ipaAddress = process.env.DEFAULT_IPA_ADDRESS || "demo-do-not-pay@instapay";

  await prisma.merchant.upsert({
    where: { id: merchantId },
    update: {},
    create: { id: merchantId, name: merchantName, status: "ACTIVE", approvedAt: new Date() },
  });

  await prisma.gatewaySettings.upsert({
    where: { id: merchantId },
    update: {},
    create: {
      id: merchantId,
      merchantName,
      ipaAddress,
      brandColor: "#5B2D82",
      verificationMode: "HYBRID",
      autoApproveOnSmsMatch: true,
      autoApproveOnOcrMatch: false,
      enableUniqueCents: true,
      sessionExpiryMinutes: 30,
      smsWebhookSecret: generateSmsWebhookSecret(),
    },
  });

  const existingKeys = await prisma.apiKey.count();
  if (existingKeys === 0) {
    const apiKey = `ipg_live_${crypto.randomBytes(24).toString("hex")}`;
    await prisma.apiKey.create({
      data: {
        merchantId,
        name: "Default Storefront API Key",
        keyPrefix: apiKey.slice(0, 16),
        keyHash: sha256(apiKey),
        webhookUrl: "",
        webhookSecret: "whsec_" + crypto.randomBytes(24).toString("hex"),
        isActive: true,
      },
    });
    console.log("Seeded API key (shown once, save it now):", apiKey);
  }

  const existingSessions = await prisma.paymentSession.count();
  if (existingSessions === 0) {
    const now = Date.now();
    await prisma.paymentSession.createMany({
      data: [
        {
          merchantId,
          id: "cs_demo_pending_01",
          orderRef: "ORD-2026-101",
          title: "Annual Pro Subscription",
          description: "12-month SaaS workspace license",
          amountPiasters: 45000,
          uniqueSuffixPiasters: 17,
          payablePiasters: 45017,
          currency: "EGP",
          status: "PENDING",
          customerName: "Omar Hassan",
          customerEmail: "omar@example.com",
          expiresAt: new Date(now + 28 * 60 * 1000),
        },
        {
          merchantId,
          id: "cs_demo_review_02",
          orderRef: "ORD-2026-102",
          title: "UI Design System Kit",
          description: "Commercial license bundle",
          amountPiasters: 120000,
          uniqueSuffixPiasters: 42,
          payablePiasters: 120042,
          currency: "EGP",
          status: "UNDER_REVIEW",
          customerName: "Salma Adel",
          customerEmail: "salma@example.com",
          senderIpa: "salma.adel@instapay",
          transactionRef: "IPN4928173645",
          expiresAt: new Date(now + 20 * 60 * 1000),
        },
        {
          merchantId,
          id: "cs_demo_paid_03",
          orderRef: "ORD-2026-099",
          title: "Consultation Session (60 min)",
          amountPiasters: 80000,
          uniqueSuffixPiasters: 9,
          payablePiasters: 80009,
          currency: "EGP",
          status: "PAID",
          verificationMethod: "SMS_AUTO",
          customerName: "Karim Nabil",
          customerEmail: "karim@example.com",
          senderIpa: "karim@instapay",
          transactionRef: "5109283746",
          paidAt: new Date(now - 35 * 60 * 1000),
          expiresAt: new Date(now - 5 * 60 * 1000),
        },
      ],
    });
  }

  console.log("Database seeded successfully.");
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
