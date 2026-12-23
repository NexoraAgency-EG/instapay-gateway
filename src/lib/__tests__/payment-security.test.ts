import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { NextRequest } from "next/server";
import { isAllowedSender, parseSenderList } from "../auto-approve";
import { parseIncomingPaymentMessage } from "../sms-parser";
import {
  PUBLISHED_SMS_SECRET,
  getAdminConfigError,
  safeEqual,
  telegramWebhookSecret,
} from "../secrets";

describe("bank SMS direction and amount", () => {
  const credits: Array<[string, string, number, string | null]> = [
    ["instant transfer, NBE wording", "تم إضافة تحويل لحظي لحسابكم رقم 1234 بمبلغ 200.13 جم من MOHAMED ALI رقم مرجعي 501087662186", 20013, "501087662186"],
    ["through the instant payments network", "تم إضافة مبلغ 200.13 جم لحسابك عبر شبكة المدفوعات اللحظية رقم مرجعي 501087662186", 20013, "501087662186"],
    ["balance before the amount", "رصيدك 5000.00 جم. تم إضافة مبلغ 200.13 جم رقم مرجعي 501087662190", 20013, "501087662190"],
    ["balance after the amount", "تم استلام مبلغ 200.13 جنيه. رصيدك الحالي 5000.00 جنيه", 20013, null],
    ["English with balance", "You have received EGP 1,200.42 via InstaPay. Ref: IPN4928173645. Available balance: EGP 9,000.00", 120042, "IPN4928173645"],
    ["payer mobile is not a reference", "تم استلام مبلغ 150 جنيه من رقم 01012345678", 15000, null],
  ];
  for (const [name, message, piasters, reference] of credits) {
    it(`accepts: ${name}`, () => {
      const parsed = parseIncomingPaymentMessage(message, "NBE");
      assert.equal(parsed.isCredit, true);
      assert.equal(parsed.amountPiasters, piasters);
      assert.equal(parsed.reference, reference);
    });
  }

  const notPayments: Array<[string, string]> = [
    ["outgoing instant transfer", "تم تنفيذ تحويل لحظي من حسابكم رقم 1234 بمبلغ 200.13 جم الى MOHAMED ALI رقم مرجعي 501087662186"],
    ["outgoing transfer", "تم تحويل بمبلغ 200.13 جم من حسابك الى AHMED رقم مرجعي 501087662187"],
    ["outgoing transfer without 'your account'", "تم تحويل مبلغ 200.13 جم الى AHMED عبر انستاباي"],
    ["outgoing in English", "Instant transfer of EGP 200.13 from your account to AHMED via InstaPay. Ref 501087662188"],
    ["failed transfer", "عفوا لم يتم تنفيذ تحويل لحظي لحسابكم بمبلغ 200.13 جم"],
    ["failed in English", "InstaPay transfer of EGP 200.13 to your account failed"],
    ["refund", "تم استرداد مبلغ 200.13 جم لحسابك"],
    ["InstaPay mention only", "InstaPay: EGP 200.13"],
  ];
  for (const [name, message] of notPayments) {
    it(`ignores: ${name}`, () => {
      assert.equal(parseIncomingPaymentMessage(message, "InstaPay").isCredit, false);
    });
  }

  it("does not guess between two possible amounts", () => {
    const parsed = parseIncomingPaymentMessage("تم إضافة 200.13 جم ثم 300.50 جم لحسابك", "NBE");
    assert.equal(parsed.amountPiasters, null);
  });
});

describe("allowed SMS senders", () => {
  it("cleans the list and matches whole names only", () => {
    const list = parseSenderList(" CIB-EG,  cib-eg ، e&  money\n\nBanK-AlAhly,");
    assert.deepEqual(list, ["CIB-EG", "e& money", "BanK-AlAhly"]);
    assert.equal(isAllowedSender("E& Money", list), true);
    assert.equal(isAllowedSender("CIB", list), false);
    assert.equal(isAllowedSender("", list), false);
  });
});

describe("admin configuration in production", () => {
  const env = process.env as Record<string, string | undefined>;
  const saved = { ...env };
  after(() => {
    for (const key of ["NODE_ENV", "ADMIN_PASSWORD", "SESSION_SECRET"]) {
      if (saved[key] === undefined) delete env[key];
      else env[key] = saved[key];
    }
  });

  it("locks admin access until private values are set", () => {
    env.NODE_ENV = "production";
    env.SESSION_SECRET = "x".repeat(48);
    for (const password of [undefined, "admin1234", "change-me-strong-password"]) {
      if (password === undefined) delete env.ADMIN_PASSWORD;
      else env.ADMIN_PASSWORD = password;
      assert.match(getAdminConfigError() ?? "", /ADMIN_PASSWORD/);
    }
    env.ADMIN_PASSWORD = "a private password";
    assert.equal(getAdminConfigError(), null);
    for (const secret of ["short", "local-dev-secret-change-in-production-32bytes"]) {
      env.SESSION_SECRET = secret;
      assert.match(getAdminConfigError() ?? "", /SESSION_SECRET/);
    }
  });

  it("compares secrets of any length and encoding", () => {
    assert.equal(safeEqual("سر", "سر"), true);
    assert.equal(safeEqual("سر", "ab"), false);
    assert.equal(safeEqual("", "abc"), false);
  });
});

describe("payment confirmation routes", () => {
  const BOT_TOKEN = "123456:test-token";
  const CHAT_ID = "-100777";
  const merchantId = "default";
  const repoRoot = process.cwd();
  const realFetch = globalThis.fetch;
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ipg-test-"));
  let ocrReply: Record<string, unknown> = {};
  const telegramMessages: string[] = [];
  const telegramEdits: string[] = [];
  let telegramError: { status: number; description: string } | null = null;

  let prisma: typeof import("../db").prisma;
  let sessions: typeof import("../sessions");
  let merchants: typeof import("../merchants");
  let smsRoute: typeof import("../../app/api/webhooks/sms/route");
  let telegramRoute: typeof import("../../app/api/webhooks/telegram/route");
  let checkoutRoute: typeof import("../../app/api/checkout/[id]/route");

  before(async () => {
    process.env.DATABASE_URL = `file:${path.join(tmp, "test.db").replace(/\\/g, "/")}`;
    execSync("npx prisma migrate deploy", { cwd: repoRoot, stdio: "pipe" });
    // No test may reach a real service; the OCR provider is answered locally.
    globalThis.fetch = async (input, init) => {
      if (String(input).endsWith("/sendMessage")) {
        telegramMessages.push(JSON.parse(String(init?.body)).text);
      }
      if (String(input).endsWith("/editMessageText")) {
        telegramEdits.push(JSON.parse(String(init?.body)).text);
      }
      if (telegramError && String(input).includes("api.telegram.org")) {
        return Response.json({ ok: false, description: telegramError.description }, { status: telegramError.status });
      }
      const isOcr = String(input).includes("api.openai.com");
      const content = JSON.stringify(ocrReply);
      return Response.json(isOcr ? { choices: [{ message: { content } }] } : { ok: true });
    };
    process.chdir(tmp); // receipts are written under the working directory
    ({ prisma } = await import("../db"));
    sessions = await import("../sessions");
    merchants = await import("../merchants");
    smsRoute = await import("../../app/api/webhooks/sms/route");
    telegramRoute = await import("../../app/api/webhooks/telegram/route");
    checkoutRoute = await import("../../app/api/checkout/[id]/route");
  });

  after(async () => {
    globalThis.fetch = realFetch;
    process.chdir(repoRoot);
    await prisma.$disconnect();
    fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  });

  beforeEach(async () => {
    await prisma.merchant.deleteMany();
    await merchants.createMerchant({
      id: merchantId,
      name: "Shop",
      status: "ACTIVE",
      ipaAddress: "shop@instapay",
    });
  });

  const status = async (id: string) =>
    (await prisma.paymentSession.findUniqueOrThrow({ where: { id } })).status;
  const egp = (piasters: number) => (piasters / 100).toFixed(2);
  const post = (url: string, body: unknown, headers: Record<string, string> = {}) =>
    new NextRequest(`http://localhost${url}`, {
      method: "POST",
      body: JSON.stringify(body),
      headers,
    });
  const sendSms = (message: string, secret: string, sender: string | undefined = "NBE") =>
    smsRoute.POST(post("/api/webhooks/sms", { sender, message }, { "x-webhook-secret": secret }));
  /** Pays a new order by SMS from `sender` and returns the outcome. */
  const payBySms = async (amountEgp: number, sender: string, withSender = true) => {
    const session = await sessions.createPaymentSession({ merchantId, amountEgp, title: "Order" });
    const { smsWebhookSecret } = await merchants.getSettings(merchantId);
    const res = await smsRoute.POST(
      post(
        "/api/webhooks/sms",
        {
          ...(withSender ? { sender } : {}),
          message: `تم استلام مبلغ ${egp(session.payablePiasters)} جنيه رقم العملية ${Date.now()}${Math.floor(Math.random() * 90 + 10)}`,
        },
        { "x-webhook-secret": smsWebhookSecret }
      )
    );
    return { session, result: (await res.json()).status, status: await status(session.id) };
  };
  const configure = async (data: {
    allowedSmsSenders?: string;
    maxAutoApprovePiasters?: number | null;
    telegramBotToken?: string;
    telegramChatId?: string;
    enableUniqueCents?: boolean;
  }) => {
    await merchants.getSettings(merchantId);
    await prisma.gatewaySettings.update({ where: { id: merchantId }, data });
  };

  it("gives each install its own SMS secret and refuses the published one", async () => {
    await configure({ allowedSmsSenders: "NBE" });
    const session = await sessions.createPaymentSession({ merchantId, amountEgp: 200, title: "Order" });
    const message = `تم استلام مبلغ ${egp(session.payablePiasters)} جنيه رقم العملية 501087662186`;

    assert.equal((await sendSms(message, PUBLISHED_SMS_SECRET)).status, 401);
    assert.equal(await status(session.id), "PENDING");

    const { smsWebhookSecret } = await merchants.getSettings(merchantId);
    assert.equal((await sendSms(message, smsWebhookSecret)).status, 200);
    assert.equal(await status(session.id), "PAID");
  });

  it("replaces the published SMS secret on an existing install, once", async () => {
    await prisma.gatewaySettings.update({
      where: { id: merchantId },
      data: { smsWebhookSecret: PUBLISHED_SMS_SECRET },
    });
    const first = (await merchants.getSettings(merchantId)).smsWebhookSecret;
    assert.notEqual(first, PUBLISHED_SMS_SECRET);
    assert.equal((await merchants.getSettings(merchantId)).smsWebhookSecret, first);
  });

  it("does not confirm an order from the merchant's own outgoing transfer", async () => {
    const session = await sessions.createPaymentSession({ merchantId, amountEgp: 300, title: "Order" });
    const { smsWebhookSecret } = await merchants.getSettings(merchantId);
    await sendSms(
      `تم تنفيذ تحويل لحظي من حسابكم بمبلغ ${egp(session.payablePiasters)} جم الى AHMED رقم مرجعي 501087662199`,
      smsWebhookSecret
    );
    assert.equal(await status(session.id), "PENDING");
  });

  it("holds every SMS match for review until a bank sender is allowed", async () => {
    assert.equal((await payBySms(100, "NBE")).status, "UNDER_REVIEW");
    await configure({ allowedSmsSenders: "CIB-EG, BanK-AlAhly" });
    assert.equal((await payBySms(100, "bank-alahly ")).status, "PAID");
  });

  it("leaves an order untouched when the SMS sender is not allowed", async () => {
    await configure({ allowedSmsSenders: "CIB-EG" });
    for (const [sender, withSender] of [["CIB-EG2", true], ["CIB", true], ["01012345678", true], ["", false]] as const) {
      const outcome = await payBySms(100, sender, withSender);
      assert.equal(outcome.result, "UNTRUSTED_SENDER");
      assert.equal(outcome.status, "PENDING");
    }
  });

  it("holds amounts above the limit and tells the merchant why", async () => {
    await configure({
      allowedSmsSenders: "NBE",
      maxAutoApprovePiasters: 50050,
      enableUniqueCents: false,
      telegramBotToken: BOT_TOKEN,
      telegramChatId: CHAT_ID,
    });
    const atLimit = await sessions.createPaymentSession({ merchantId, amountEgp: 500.5, title: "Order" });
    const { smsWebhookSecret } = await merchants.getSettings(merchantId);
    await sendSms("تم استلام مبلغ 500.50 جنيه رقم العملية 501087662201", smsWebhookSecret);
    assert.equal(await status(atLimit.id), "PAID");
    await configure({ enableUniqueCents: true });

    telegramMessages.length = 0;
    const above = await payBySms(501, "NBE");
    assert.equal(above.status, "UNDER_REVIEW");
    assert.equal(telegramMessages.length, 1);
    assert.match(telegramMessages[0], /500\.50 جنيه/);

    await configure({ maxAutoApprovePiasters: null });
    assert.equal((await payBySms(5000, "NBE")).status, "PAID");
  });

  it("accepts Telegram approvals only with the secret and from the merchant chat", async () => {
    await merchants.getSettings(merchantId);
    await prisma.gatewaySettings.update({
      where: { id: merchantId },
      data: { telegramBotToken: BOT_TOKEN, telegramChatId: CHAT_ID },
    });
    const session = await sessions.createPaymentSession({ merchantId, amountEgp: 400, title: "Box <A&B>" });
    const press = (chatId: string | null, secret?: string) =>
      telegramRoute.POST(
        post(
          "/api/webhooks/telegram",
          {
            callback_query: {
              id: "1",
              from: { username: "ahmed_ali" },
              data: `approve:${session.id}`,
              ...(chatId ? { message: { chat: { id: chatId }, message_id: 1 } } : {}),
            },
          },
          secret ? { "x-telegram-bot-api-secret-token": secret } : {}
        )
      );
    const secret = telegramWebhookSecret(BOT_TOKEN);

    assert.equal((await press(CHAT_ID)).status, 401);
    assert.equal((await press(CHAT_ID, "guess")).status, 401);
    await press(null, secret);
    await press("999", secret);
    assert.equal(await status(session.id), "PENDING");

    await press(CHAT_ID, secret);
    assert.equal(await status(session.id), "PAID");
    assert.equal(telegramEdits.length, 1);
    assert.match(telegramEdits[0], /الدفع اتأكد/);
    assert.match(telegramEdits[0], /Box &lt;A&amp;B&gt;/);
    assert.match(telegramEdits[0], /@ahmed_ali/);

    await press(CHAT_ID, secret);
    assert.match(telegramEdits[1], /متأكدة من قبل كده/);
  });

  it("explains why a Telegram test message did not arrive", async () => {
    const { sendTelegramTest } = await import("../telegram");
    assert.equal(await sendTelegramTest(BOT_TOKEN, CHAT_ID, "Shop"), null);
    try {
      telegramError = { status: 401, description: "Unauthorized" };
      assert.match((await sendTelegramTest(BOT_TOKEN, CHAT_ID, "Shop"))!, /bot token/);
      telegramError = { status: 400, description: "Bad Request: chat not found" };
      assert.match((await sendTelegramTest(BOT_TOKEN, CHAT_ID, "Shop"))!, /press Start/);
    } finally {
      telegramError = null;
    }
  });

  it("never turns a paid session back, and confirms it only once", async () => {
    const { id } = await sessions.createPaymentSession({ merchantId, amountEgp: 500, title: "Order" });
    const pay = () => sessions.markSessionPaid({ merchantId, sessionId: id, verificationMethod: "SMS_AUTO" });
    const results = await Promise.all([pay(), pay()]);
    assert.equal(results.filter((r) => r.changed).length, 1);

    assert.equal((await sessions.markSessionRejected({ merchantId, sessionId: id })).changed, false);
    assert.equal(await status(id), "PAID");
  });

  it("lets a person, but not an SMS, confirm an expired session", async () => {
    const { id } = await sessions.createPaymentSession({ merchantId, amountEgp: 500, title: "Order" });
    await prisma.paymentSession.update({ where: { id }, data: { status: "EXPIRED" } });

    await sessions.markSessionPaid({ merchantId, sessionId: id, verificationMethod: "SMS_AUTO" });
    assert.equal(await status(id), "EXPIRED");
    await sessions.markSessionPaid({ merchantId, sessionId: id, verificationMethod: "ADMIN_MANUAL" });
    assert.equal(await status(id), "PAID");
  });

  it("auto-approves a receipt only for the exact amount and an unused reference", async () => {
    await merchants.getSettings(merchantId);
    await prisma.gatewaySettings.update({
      where: { id: merchantId },
      data: { ocrProvider: "OPENAI_VISION", ocrApiKey: "test", autoApproveOnOcrMatch: true },
    });
    const submit = async (offsetPiasters: number, referenceNumber: string | null) => {
      const s = await sessions.createPaymentSession({ merchantId, amountEgp: 600, title: "Order" });
      ocrReply = { amountEgp: (s.payablePiasters + offsetPiasters) / 100, referenceNumber };
      const form = new FormData();
      form.set("receipt", new File([Buffer.from("89504e470d0a1a0a00", "hex")], "receipt.png", { type: "image/png" }));
      const req = new NextRequest(`http://localhost/api/checkout/${s.id}`, {
        method: "POST",
        headers: { "x-forwarded-for": "10.0.0.9" },
        body: form,
      });
      await checkoutRoute.POST(req, { params: Promise.resolve({ id: s.id }) });
      return status(s.id);
    };

    assert.equal(await submit(-50, "501087662186"), "UNDER_REVIEW");
    assert.equal(await submit(0, null), "UNDER_REVIEW");
    assert.equal(await submit(0, "501087662186"), "PAID");
    assert.equal(await submit(0, "501087662186"), "UNDER_REVIEW");

    await configure({ maxAutoApprovePiasters: 10000 });
    assert.equal(await submit(0, "501087662187"), "UNDER_REVIEW");
  });
});
