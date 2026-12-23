import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { NextRequest } from "next/server";
import { parseIncomingPaymentMessage } from "../sms-parser";

const BANK_APP = "com.bank.app";
const MINUTE = 60_000;
const merchantId = "default";

describe("automatic confirmation", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ipg-auto-"));
  const realFetch = globalThis.fetch;
  const telegram: string[] = [];
  const hooks: Array<{ body: string; signature: string; url: string }> = [];
  let hookStatus = 200;
  let shopUrl = "";
  const shop = http.createServer((req, res) => {
    let body = "";
    req.on("data", (chunk) => (body += chunk));
    req.on("end", () => {
      const signature = String(req.headers["x-instapay-signature"] ?? "");
      hooks.push({ url: req.url ?? "", signature, body });
      res.writeHead(hookStatus, { Location: "/moved" }).end();
    });
  });

  let prisma: typeof import("../db").prisma;
  let sessions: typeof import("../sessions");
  let merchants: typeof import("../merchants");
  let devices: typeof import("../devices");
  let webhooks: typeof import("../webhooks");
  let balance: typeof import("../balance");
  let pairRoute: typeof import("../../app/api/device/pair/route");
  let messageRoute: typeof import("../../app/api/device/messages/route");
  let heartbeatRoute: typeof import("../../app/api/device/heartbeat/route");
  let buttonRoute: typeof import("../../app/api/buttons/[id]/route");
  let connectRoute: typeof import("../../app/api/v1/webhook/route");

  before(async () => {
    process.env.DATABASE_URL = `file:${path.join(tmp, "test.db").replace(/\\/g, "/")}`;
    execSync("npx prisma migrate deploy", { stdio: "pipe" });
    await new Promise<void>((resolve) => shop.listen(0, "127.0.0.1", resolve));
    shopUrl = `http://127.0.0.1:${(shop.address() as AddressInfo).port}/hook`;
    globalThis.fetch = async (input, init) => {
      const url = String(input);
      if (url.includes("api.telegram.org")) {
        if (url.endsWith("/sendMessage")) telegram.push(JSON.parse(String(init?.body)).text);
        return Response.json({ ok: true });
      }
      throw new Error(`Unexpected request to ${url}`);
    };
    ({ prisma } = await import("../db"));
    sessions = await import("../sessions");
    merchants = await import("../merchants");
    devices = await import("../devices");
    webhooks = await import("../webhooks");
    balance = await import("../balance");
    pairRoute = await import("../../app/api/device/pair/route");
    messageRoute = await import("../../app/api/device/messages/route");
    heartbeatRoute = await import("../../app/api/device/heartbeat/route");
    buttonRoute = await import("../../app/api/buttons/[id]/route");
    connectRoute = await import("../../app/api/v1/webhook/route");
  });

  after(async () => {
    globalThis.fetch = realFetch;
    shop.close();
    await prisma.$disconnect();
    fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  });

  let token = "";
  let deviceId = "";
  let address = 0;

  beforeEach(async () => {
    telegram.length = 0;
    hooks.length = 0;
    hookStatus = 200;
    await prisma.merchant.deleteMany();
    await merchants.createMerchant({
      id: merchantId,
      name: "Shop",
      status: "ACTIVE",
      ipaAddress: "shop@instapay",
    });
    await prisma.gatewaySettings.update({
      where: { id: merchantId },
      data: { telegramBotToken: "1:test", telegramChatId: "7", maxAutoApprovePiasters: 100_000 },
    });
    ({ token, deviceId } = await pair());
    await heartbeat({ smsSenders: ["CIB-EG"], appPackages: [BANK_APP] });
  });

  const request = (body: unknown, bearer = "", method = "POST") =>
    new NextRequest("http://localhost/api", {
      method,
      body: JSON.stringify(body),
      headers: { authorization: `Bearer ${bearer}`, "x-forwarded-for": `10.0.0.${address}` },
    });
  const pair = async () => {
    address++; // a new visitor, so the rate limit does not mix tests
    const { code } = await devices.createPairingCode(merchantId);
    const res = await pairRoute.POST(request({ code, name: "Shop phone" }), {});
    assert.equal(res.status, 201);
    return (await res.json()) as { token: string; deviceId: string };
  };
  const heartbeat = (body: unknown) => heartbeatRoute.POST(request(body, token), {});
  const receive = async (
    source: "SMS" | "APP",
    message: string,
    options: { sender?: string; receivedAt?: number; eventId?: string } = {}
  ) => {
    const res = await messageRoute.POST(
      request(
        {
          eventId: options.eventId ?? crypto.randomUUID(),
          source,
          sender: options.sender ?? (source === "APP" ? BANK_APP : "CIB-EG"),
          message,
          receivedAt: options.receivedAt ?? Date.now(),
        },
        token
      ),
      {}
    );
    assert.equal(res.status, 200);
    return (await res.json()).status as string;
  };
  const order = (amountEgp: number) =>
    sessions.createPaymentSession({ merchantId, amountEgp, title: "Order" });
  const status = async (id: string) =>
    (await prisma.paymentSession.findUniqueOrThrow({ where: { id } })).status;
  let reference = 700000000000;
  const credit = (piasters: number, balanceAfter?: number, ref: number | null = ++reference) =>
    `تم استلام مبلغ ${(piasters / 100).toFixed(2)} جنيه` +
    (ref === null ? "" : ` رقم العملية ${ref}`) +
    (balanceAfter === undefined ? "" : ` رصيدك الحالي ${(balanceAfter / 100).toFixed(2)} جنيه`);

  describe("phone pairing", () => {
    it("accepts each code once and stores only a hash of the token", async () => {
      const { code } = await devices.createPairingCode(merchantId);
      assert.equal((await pairRoute.POST(request({ code }), {})).status, 201);
      assert.equal((await pairRoute.POST(request({ code }), {})).status, 400);
      const saved = await prisma.device.findUniqueOrThrow({ where: { id: deviceId } });
      assert.equal(JSON.stringify(saved).includes(token), false);
    });

    it("refuses expired codes and unknown phones", async () => {
      const { code } = await devices.createPairingCode(merchantId);
      await prisma.devicePairing.updateMany({ data: { expiresAt: new Date(Date.now() - 1) } });
      assert.equal((await pairRoute.POST(request({ code }), {})).status, 400);
      assert.equal((await messageRoute.POST(request({}, "ipd_wrong"), {})).status, 401);
      await prisma.device.delete({ where: { id: deviceId } });
      assert.equal((await heartbeat({})).status, 401);
    });

    it("limits guessing", async () => {
      address++;
      const codes = [];
      for (let i = 0; i < 11; i++) codes.push((await pairRoute.POST(request({ code: "x" }), {})).status);
      assert.equal(codes.at(-1), 429);
    });
  });

  describe("trust", () => {
    it("confirms any amount from the chosen bank app", async () => {
      const session = await order(5000);
      assert.equal(await receive("APP", credit(session.payablePiasters)), "MATCHED");
      const saved = await prisma.paymentSession.findUniqueOrThrow({ where: { id: session.id } });
      assert.deepEqual([saved.status, saved.verificationMethod], ["PAID", "APP_AUTO"]);
    });

    it("ignores other apps, even when an SMS name matches", async () => {
      const session = await order(50);
      for (const sender of ["com.other.app", "CIB-EG"]) {
        assert.equal(await receive("APP", credit(session.payablePiasters), { sender }), "UNTRUSTED_SENDER");
      }
      assert.equal(await status(session.id), "PENDING");
    });

    it("never trusts a messenger or browser chosen as the bank app", async () => {
      const apps = ["com.whatsapp", "com.google.android.apps.messaging", "com.android.chrome"];
      await heartbeat({ appPackages: apps });
      const session = await order(50);
      for (const sender of apps) {
        assert.equal(await receive("APP", credit(session.payablePiasters), { sender }), "UNTRUSTED_SENDER");
      }
      assert.equal(await status(session.id), "PENDING");
    });

    it("keeps the limit for an SMS that proves nothing", async () => {
      const [small, large] = [await order(50), await order(5000)];
      await receive("SMS", credit(small.payablePiasters));
      await receive("SMS", credit(large.payablePiasters));
      assert.equal(await status(small.id), "PAID");
      assert.equal(await status(large.id), "UNDER_REVIEW");
    });

    it("does nothing for a phone with no bank chosen", async () => {
      await heartbeat({ smsSenders: [], appPackages: [] });
      const session = await order(50);
      assert.equal(await receive("SMS", credit(session.payablePiasters)), "UNTRUSTED_SENDER");
      assert.equal(await receive("APP", credit(session.payablePiasters)), "UNTRUSTED_SENDER");
      assert.equal(await status(session.id), "PENDING");
    });
  });

  describe("balance check", () => {
    it("reads the balance next to the amount", () => {
      const parsed = parseIncomingPaymentMessage(credit(20013, 520013), "CIB-EG");
      assert.deepEqual([parsed.amountPiasters, parsed.balancePiasters], [20013, 520013]);
    });

    it("confirms large amounts while the balance continues, through spending too", async () => {
      await balance.setKnownBalance(merchantId, "cib-eg", 1_000_000);
      const first = await order(5000);
      let expected = 1_000_000 + first.payablePiasters;
      await receive("SMS", credit(first.payablePiasters, expected));
      assert.equal(await status(first.id), "PAID");

      expected -= 100_000;
      await receive("SMS", `تم خصم مبلغ 1000.00 جنيه من حسابك. رصيدك الحالي ${(expected / 100).toFixed(2)} جنيه`);

      const second = await order(7000);
      await receive("SMS", credit(second.payablePiasters, expected + second.payablePiasters));
      assert.equal(await status(second.id), "PAID");
    });

    it("holds a fake whose balance is wrong and does not learn from it", async () => {
      await balance.setKnownBalance(merchantId, "CIB-EG", 1_000_000);
      const session = await order(5000);
      await receive("SMS", credit(session.payablePiasters, 9_000_000));
      assert.equal(await status(session.id), "UNDER_REVIEW");
      const known = await prisma.bankBalance.findUniqueOrThrow({ where: { merchantId_sender: { merchantId, sender: "cib-eg" } } });
      assert.equal(known.balancePiasters, 1_000_000);
    });

    it("does not learn a balance from a payment the merchant approves", async () => {
      const session = await order(5000);
      await receive("SMS", credit(session.payablePiasters, 9_000_000));
      await sessions.markSessionPaid({ merchantId, sessionId: session.id, verificationMethod: "ADMIN_MANUAL" });
      assert.equal(await prisma.bankBalance.count(), 0);
    });
  });

  describe("one transfer, several messages", () => {
    it("uses the app notification to finish an order the SMS left for review", async () => {
      const session = await order(5000);
      await receive("SMS", credit(session.payablePiasters));
      assert.equal(await status(session.id), "UNDER_REVIEW");
      await receive("APP", credit(session.payablePiasters, undefined, null));
      assert.equal(await status(session.id), "PAID");
    });

    it("does not pay a second order with the second message", async () => {
      const first = await order(50);
      await receive("APP", credit(first.payablePiasters, undefined, null));
      const second = await order(50);
      await prisma.paymentSession.update({
        where: { id: second.id },
        data: { payablePiasters: first.payablePiasters },
      });
      assert.equal(await receive("SMS", credit(first.payablePiasters)), "DUPLICATE");
      assert.deepEqual([await status(first.id), await status(second.id)], ["PAID", "PENDING"]);
    });

    it("counts a message as a sign of life", async () => {
      await prisma.device.update({ where: { id: deviceId }, data: { lastSeenAt: new Date(0) } });
      await receive("SMS", "hello 5 EGP");
      await devices.alertOfflineDevices();
      assert.equal(telegram.length, 0);
    });

    it("handles a retried upload once", async () => {
      const session = await order(50);
      const eventId = crypto.randomUUID();
      const message = credit(session.payablePiasters);
      await receive("APP", message, { eventId });
      await receive("APP", message, { eventId });
      assert.equal(await prisma.incomingSmsLog.count(), 1);
    });
  });

  describe("late messages", () => {
    const expire = (id: string, minutesAgo: number) =>
      prisma.paymentSession.update({
        where: { id },
        data: {
          createdAt: new Date(Date.now() - (minutesAgo + 30) * MINUTE),
          expiresAt: new Date(Date.now() - minutesAgo * MINUTE),
        },
      });

    it("confirms an expired order when the money came in time", async () => {
      const session = await order(50);
      await expire(session.id, 60);
      await sessions.expireStaleSessions();
      assert.equal(await status(session.id), "EXPIRED");
      await receive("APP", credit(session.payablePiasters), { receivedAt: Date.now() - 65 * MINUTE });
      assert.equal(await status(session.id), "PAID");
    });

    it("does not confirm when the money came after expiry", async () => {
      const session = await order(50);
      await expire(session.id, 60);
      assert.equal(await receive("APP", credit(session.payablePiasters)), "UNMATCHED");
      assert.equal(await status(session.id), "EXPIRED");
    });

    it("does not use a message older than the order", async () => {
      const session = await order(50);
      const receivedAt = Date.now() - 30 * MINUTE;
      assert.equal(await receive("APP", credit(session.payablePiasters), { receivedAt }), "UNMATCHED");
      assert.equal(await status(session.id), "PENDING");
    });

    it("does not hand out an amount again the same day", async () => {
      const suffixes = new Set<number>();
      for (let i = 0; i < 40; i++) {
        const { id, uniqueSuffixPiasters } = await order(75);
        await prisma.paymentSession.update({ where: { id }, data: { status: "PAID" } });
        suffixes.add(uniqueSuffixPiasters);
      }
      assert.equal(suffixes.size, 40);
    });
  });

  describe("background jobs", () => {
    it("warns once when the phone goes silent and again when it is back", async () => {
      await devices.alertOfflineDevices();
      assert.equal(telegram.length, 0);
      const lastSeenAt = new Date(Date.now() - devices.OFFLINE_AFTER_MS - MINUTE);
      await prisma.device.update({ where: { id: deviceId }, data: { lastSeenAt } });
      await devices.alertOfflineDevices();
      await devices.alertOfflineDevices();
      assert.equal(telegram.length, 1);
      assert.match(telegram[0], /Shop phone has not reported/);
      await heartbeat({});
      assert.match(telegram[1], /back online/);
    });

    it("sends a failed webhook again with the same event and a fresh signature", async () => {
      const apiKey = await prisma.apiKey.create({
        data: {
          merchantId,
          name: "Store",
          keyPrefix: "ipg",
          keyHash: crypto.randomUUID(),
          webhookUrl: shopUrl,
          webhookSecret: "whsec",
        },
      });
      const session = await sessions.createPaymentSession({ merchantId, amountEgp: 50, title: "O", apiKeyId: apiKey.id });
      hookStatus = 301;
      await receive("APP", credit(session.payablePiasters));
      assert.equal(await webhooks.retryDueWebhooks(), 0, "not due yet");

      hookStatus = 200;
      const makeDue = () =>
        prisma.webhookDelivery.updateMany({
          where: { nextAttemptAt: { not: null } },
          data: { nextAttemptAt: new Date(0) },
        });
      await makeDue();
      await webhooks.retryDueWebhooks();
      await makeDue();
      await webhooks.retryDueWebhooks();
      assert.equal(hooks.length, 2);
      assert.equal(hooks[0].body, hooks[1].body);
      assert.equal(hooks.some((h) => h.url === "/moved"), false, "redirects are not followed");
      assert.equal(webhooks.verifyWebhookSignature(hooks[1].body, hooks[1].signature, "whsec"), true);
      const saved = await prisma.webhookDelivery.findFirstOrThrow({ where: { sessionId: session.id } });
      assert.deepEqual([saved.delivered, saved.attempts, saved.nextAttemptAt], [true, 2, null]);
    });
  });

  describe("store connections", () => {
    it("starts button orders at the stored price only", async () => {
      address++;
      const button = await prisma.payButton.create({
        data: { merchantId, id: "btn_abc123", title: "Course", amountPiasters: 25000 },
      });
      const params = { params: Promise.resolve({ id: button.id }) };
      const res = await buttonRoute.POST(request({ name: "Mona", amount: 1, amountPiasters: 1 }), params);
      const id = (await res.json()).checkoutPath.split("/").pop();
      const session = await prisma.paymentSession.findUniqueOrThrow({ where: { id } });
      assert.deepEqual([session.amountPiasters, session.customerName], [25000, "Mona"]);

      const codes = [];
      for (let i = 0; i < 5; i++) codes.push((await buttonRoute.POST(request({}), params)).status);
      assert.equal(codes.at(-1), 429);

      address++;
      await prisma.payButton.update({ where: { id: button.id }, data: { isActive: false } });
      assert.equal((await buttonRoute.POST(request({}), params)).status, 404);
    });

    it("connects a plugin with the API key alone", async () => {
      const key = "ipg_test_key";
      await prisma.apiKey.create({
        data: {
          merchantId,
          name: "Woo",
          keyPrefix: "ipg",
          keyHash: crypto.createHash("sha256").update(key).digest("hex"),
          webhookSecret: "whsec_woo",
        },
      });
      const url = "https://shop.test/wc-api/x";
      assert.equal((await connectRoute.PUT(request({ url }, "wrong", "PUT"), {})).status, 401);
      assert.equal((await connectRoute.PUT(request({ url: "javascript:1" }, key, "PUT"), {})).status, 400);
      const res = await connectRoute.PUT(request({ url }, key, "PUT"), {});
      assert.equal((await res.json()).webhookSecret, "whsec_woo");
    });
  });
});
