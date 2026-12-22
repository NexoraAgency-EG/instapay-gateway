import { PrismaClient } from "@prisma/client";
import crypto from "node:crypto";

const prisma = new PrismaClient();

function sha256(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

async function main() {
  const merchantName = process.env.DEFAULT_MERCHANT_NAME || "NileCraft Store";
  const ipaAddress = process.env.DEFAULT_IPA_ADDRESS || "nilecraft@instapay";

  await prisma.gatewaySettings.upsert({
    where: { id: "default" },
    update: {},
    create: {
      id: "default",
      merchantName,
      ipaAddress,
      instapayLink: "https://ipn.eg/S/nilecraft/instapay/demo",
      brandColor: "#5B2D82",
      verificationMode: "HYBRID",
      autoApproveOnSmsMatch: true,
      autoApproveOnOcrMatch: false,
      enableUniqueCents: true,
      sessionExpiryMinutes: 30,
      smsWebhookSecret: "dev-sms-webhook-secret",
    },
  });

  const existingKeys = await prisma.apiKey.count();
  if (existingKeys === 0) {
    const demoKey = "ipg_live_demo_9f8a7b6c5d4e3f2a1b0c9d8e";
    await prisma.apiKey.create({
      data: {
        name: "Default Storefront API Key",
        keyPrefix: demoKey.slice(0, 16),
        keyHash: sha256(demoKey),
        webhookUrl: "",
        webhookSecret: "whsec_" + crypto.randomBytes(24).toString("hex"),
        isActive: true,
      },
    });
    console.log("Seeded demo API key:", demoKey);
  }

  const existingSessions = await prisma.paymentSession.count();
  if (existingSessions === 0) {
    const now = Date.now();
    await prisma.paymentSession.createMany({
      data: [
        {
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
