import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFile, execSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { NextRequest } from "next/server";
import { isPublicAddress, webhookUrlProblem } from "../outbound";
import { telegramWebhookSecret } from "../secrets";

const PASSWORD = "a long password";
const OPERATOR = { username: "nexora", password: "operator password" };

type Handler = (req: NextRequest, context: never) => Promise<Response>;

describe("many merchants on one gateway", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ipg-merchants-"));
  const repoRoot = process.cwd();
  const realFetch = globalThis.fetch;
  const env = process.env as Record<string, string | undefined>;
  const savedEnv = { ...env };

  let prisma: typeof import("../db").prisma;
  let sessions: typeof import("../sessions");
  let merchants: typeof import("../merchants");
  let devices: typeof import("../devices");
  let balance: typeof import("../balance");
  const routes: Record<string, Record<string, Handler>> = {};
  let visitor = 0;

  before(async () => {
    env.DATABASE_URL = `file:${path.join(tmp, "test.db").replace(/\\/g, "/")}`;
    env.GATEWAY_MODE = "hosted";
    env.ADMIN_USERNAME = OPERATOR.username;
    env.ADMIN_PASSWORD = OPERATOR.password;
    execSync("npx prisma migrate deploy", { stdio: "pipe" });
    process.chdir(tmp); // receipts are looked up under the working directory
    globalThis.fetch = async () => Response.json({ ok: true });
    ({ prisma } = await import("../db"));
    sessions = await import("../sessions");
    merchants = await import("../merchants");
    devices = await import("../devices");
    balance = await import("../balance");
    for (const name of [
      "signup", "platform/merchants", "platform/merchants/[id]", "platform/open",
      "admin/login", "admin/password", "admin/overview", "admin/settings", "admin/sessions",
      "admin/sessions/[id]/action", "admin/api-keys", "admin/api-keys/[id]/test", "admin/telegram/test", "admin/balances", "admin/buttons",
      "admin/devices/pairing", "admin/devices/[id]", "admin/receipts/[filename]",
      "admin/webhooks/[id]/resend", "v1/sessions", "v1/sessions/[id]", "v1/sessions/[id]/cancel",
      "v1/webhook", "webhooks/sms/[merchantId]", "webhooks/telegram/[merchantId]",
      "device/messages", "device/heartbeat", "buttons/[id]", "checkout/[id]",
    ]) {
      routes[name] = await import(`../../app/api/${name}/route`);
    }
  });

  after(async () => {
    globalThis.fetch = realFetch;
    process.chdir(repoRoot);
    for (const key of ["GATEWAY_MODE", "ADMIN_USERNAME", "ADMIN_PASSWORD"]) {
      if (savedEnv[key] === undefined) delete env[key];
      else env[key] = savedEnv[key];
    }
    await prisma.$disconnect();
    fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  });

  beforeEach(async () => {
    visitor++;
    await prisma.merchant.deleteMany();
  });

  interface Call {
    method?: string;
    body?: unknown;
    cookie?: string;
    headers?: Record<string, string>;
    params?: Record<string, string>;
  }
  const call = (route: string, { method = "GET", body, cookie, headers, params = {} }: Call = {}) =>
    routes[route][method](
      new NextRequest("http://localhost/api", {
        method,
        body: body === undefined ? undefined : JSON.stringify(body),
        headers: {
          "x-forwarded-for": `10.1.0.${visitor}`,
          ...(cookie ? { cookie } : {}),
          ...headers,
        },
      }),
      { params: Promise.resolve(params) } as never
    );
  const cookieOf = (res: Response) => (res.headers.get("set-cookie") ?? "").split(";")[0];
  const login = (username: string, password: string) =>
    call("admin/login", { method: "POST", body: { username, password } });
  const operator = async () => cookieOf(await login(OPERATOR.username, OPERATOR.password));

  /** An active merchant with one of everything. */
  const shop = async (name: string) => {
    const email = `${name}@shop.test`;
    const { id: merchantId } = await merchants.createMerchant({
      name,
      status: "ACTIVE",
      ipaAddress: `${name}@instapay`,
      login: { email, password: PASSWORD },
    });
    await prisma.gatewaySettings.update({
      where: { id: merchantId },
      data: { allowedSmsSenders: "NBE", telegramBotToken: `1:${name}`, telegramChatId: "7" },
    });
    const key = `key_${name}`;
    const apiKey = await prisma.apiKey.create({
      data: {
        merchantId,
        name: `${name} key`,
        keyPrefix: key,
        keyHash: crypto.createHash("sha256").update(key).digest("hex"),
        webhookSecret: `whsec_${name}`,
      },
    });
    const session = await sessions.createPaymentSession({
      merchantId,
      amountEgp: 100,
      title: `${name} order`,
      apiKeyId: apiKey.id,
    });
    const paired = await devices.pairDevice({
      code: (await devices.createPairingCode(merchantId)).code,
      name: `${name} phone`,
    });
    assert.ok(paired);
    const button = await prisma.payButton.create({
      data: { merchantId, id: `btn_${name}`, title: `${name} button`, amountPiasters: 5000 },
    });
    await balance.setKnownBalance(merchantId, "NBE", 100_000);
    const { smsWebhookSecret } = await merchants.getSettings(merchantId);
    const cookie = cookieOf(await login(email, PASSWORD));
    assert.ok(cookie);
    return { merchantId, email, key, apiKey, session, paired, button, smsWebhookSecret, cookie };
  };
  const statusOf = async (id: string) =>
    (await prisma.paymentSession.findUniqueOrThrow({ where: { id } })).status;
  const sms = (piasters: number) =>
    `تم استلام مبلغ ${(piasters / 100).toFixed(2)} جنيه رقم العملية ${crypto.randomInt(1e11, 9e11)}`;

  describe("separation", () => {
    it("shows each merchant only their own data", async () => {
      const a = await shop("alpha");
      const b = await shop("beta");
      const json = JSON.stringify(await (await call("admin/overview", { cookie: a.cookie })).json());
      assert.match(json, /alpha order/);
      assert.match(json, /alpha phone/);
      assert.equal(json.includes("beta"), false);
      assert.equal(json.includes(b.smsWebhookSecret), false);
      assert.equal(json.includes("1:alpha"), false, "bot tokens stay masked");
    });

    it("refuses to touch another merchant's records by id", async () => {
      const a = await shop("alpha");
      const b = await shop("beta");
      const delivery = await prisma.webhookDelivery.create({
        data: {
          sessionId: b.session.id,
          event: "payment.confirmed",
          targetUrl: "https://beta.test",
          payload: "{}",
          signature: "x",
        },
      });
      const receipt = `${b.session.id}_ab.png`;
      fs.mkdirSync(path.join(tmp, "data", "uploads"), { recursive: true });
      fs.writeFileSync(path.join(tmp, "data", "uploads", receipt), "image");
      await prisma.paymentSession.update({
        where: { id: b.session.id },
        data: { receiptImageName: receipt },
      });

      const attempts: Array<[string, Call]> = [
        ["admin/sessions/[id]/action", { method: "POST", body: { action: "approve" }, params: { id: b.session.id } }],
        ["admin/sessions/[id]/action", { method: "POST", body: { action: "reject" }, params: { id: b.session.id } }],
        ["admin/devices/[id]", { method: "DELETE", params: { id: b.paired.deviceId } }],
        ["admin/api-keys", { method: "PATCH", body: { id: b.apiKey.id, isActive: false, webhookUrl: "https://alpha.test" } }],
        ["admin/buttons", { method: "PATCH", body: { id: b.button.id, isActive: false } }],
        ["admin/api-keys/[id]/test", { method: "POST", params: { id: b.apiKey.id } }],
        ["admin/webhooks/[id]/resend", { method: "POST", params: { id: delivery.id } }],
        ["admin/receipts/[filename]", { params: { filename: receipt } }],
      ];
      const before = async () =>
        JSON.stringify([
          await prisma.paymentSession.findUnique({ where: { id: b.session.id } }),
          await prisma.device.findUnique({ where: { id: b.paired.deviceId } }),
          await prisma.apiKey.findUnique({ where: { id: b.apiKey.id } }),
          await prisma.payButton.findUnique({ where: { id: b.button.id } }),
          await prisma.webhookDelivery.findMany({ where: { sessionId: b.session.id } }),
        ]);
      const untouched = await before();
      for (const [route, options] of attempts) {
        await call(route, { ...options, cookie: a.cookie });
      }
      assert.equal(await before(), untouched);
      const receiptParams = { params: { filename: receipt } };
      assert.equal((await call("admin/receipts/[filename]", { ...receiptParams, cookie: a.cookie })).status, 404);
      assert.equal((await call("admin/receipts/[filename]", { ...receiptParams, cookie: b.cookie })).status, 200);
      assert.equal((await call("admin/receipts/[filename]", receiptParams)).status, 401);

      await call("admin/balances", { method: "POST", cookie: a.cookie, body: { sender: "NBE", balancePiasters: 5 } });
      const known = await prisma.bankBalance.findMany({ where: { merchantId: b.merchantId } });
      assert.deepEqual(known.map((k) => k.balancePiasters), [100_000]);
    });

    it("keeps API keys to their own payments", async () => {
      const a = await shop("alpha");
      const b = await shop("beta");
      const headers = { authorization: `Bearer ${a.key}` };
      const list = JSON.stringify(await (await call("v1/sessions", { headers })).json());
      assert.match(list, /alpha order/);
      assert.equal(list.includes("beta"), false);
      const params = { id: b.session.id };
      assert.equal((await call("v1/sessions/[id]", { headers, params })).status, 404);
      await call("v1/sessions/[id]/cancel", { method: "POST", headers, params });
      assert.equal(await statusOf(b.session.id), "PENDING");
    });

    it("tests only the merchant's own Telegram bot", async () => {
      const a = await shop("alpha");
      await shop("beta");
      const sent: string[] = [];
      const realFetch = globalThis.fetch;
      globalThis.fetch = async (input) => {
        sent.push(String(input));
        return Response.json({ ok: true });
      };
      try {
        const body = { telegramBotToken: "••••saved", telegramChatId: "7" };
        assert.equal((await call("admin/telegram/test", { method: "POST", body })).status, 401);
        assert.equal((await call("admin/telegram/test", { method: "POST", body, cookie: a.cookie })).status, 200);
        const empty = { method: "POST", body: { telegramChatId: "7" }, cookie: a.cookie };
        assert.equal((await call("admin/telegram/test", empty)).status, 400);
      } finally {
        globalThis.fetch = realFetch;
      }
      assert.deepEqual(sent, ["https://api.telegram.org/bot1:alpha/sendMessage"]);
    });

    it("matches bank messages only with the orders of the merchant who received them", async () => {
      const a = await shop("alpha");
      const b = await shop("beta");
      // The hard case: both wait for exactly the same amount.
      await prisma.paymentSession.updateMany({ data: { payablePiasters: 10007 } });

      const send = (merchantId: string, secret: string) =>
        call("webhooks/sms/[merchantId]", {
          method: "POST",
          params: { merchantId },
          headers: { "x-webhook-secret": secret },
          body: { sender: "NBE", message: sms(10007) },
        });
      assert.equal((await send(b.merchantId, a.smsWebhookSecret)).status, 401);
      assert.equal((await send(a.merchantId, a.smsWebhookSecret)).status, 200);
      assert.equal(await statusOf(a.session.id), "PAID");
      assert.equal(await statusOf(b.session.id), "PENDING");

      await call("device/heartbeat", {
        method: "POST",
        headers: { authorization: `Bearer ${a.paired.token}` },
        body: { smsSenders: ["NBE"], appPackages: ["com.bank.app"] },
      });
      await call("device/messages", {
        method: "POST",
        headers: { authorization: `Bearer ${a.paired.token}` },
        body: { eventId: crypto.randomUUID(), source: "APP", sender: "com.bank.app", message: sms(10007), receivedAt: Date.now() },
      });
      assert.equal(await statusOf(b.session.id), "PENDING");
    });

    it("keeps Telegram approvals inside one merchant", async () => {
      const a = await shop("alpha");
      const b = await shop("beta");
      const press = (merchantId: string, bot: string) =>
        call("webhooks/telegram/[merchantId]", {
          method: "POST",
          params: { merchantId },
          headers: { "x-telegram-bot-api-secret-token": telegramWebhookSecret(bot) },
          body: {
            callback_query: {
              id: "1",
              data: `approve:${b.session.id}`,
              message: { chat: { id: "7" }, message_id: 1 },
            },
          },
        });
      await press(a.merchantId, "1:alpha");
      await press(b.merchantId, "1:alpha");
      assert.equal(await statusOf(b.session.id), "PENDING");
      await press(b.merchantId, "1:beta");
      assert.equal(await statusOf(b.session.id), "PAID");
    });
  });

  describe("protection", () => {
    const create = (key: string, body: unknown, headers: Record<string, string> = {}) =>
      call("v1/sessions", {
        method: "POST",
        body,
        headers: { authorization: `Bearer ${key}`, ...headers },
      });

    it("creates one payment for a repeated request, even at the same moment", async () => {
      const a = await shop("alpha");
      const b = await shop("beta");
      const body = { amount: 250, title: "Order 9" };
      const once = { "idempotency-key": "order-9" };
      const results = await Promise.all([1, 2, 3].map(() => create(a.key, body, once)));
      assert.deepEqual(results.map((r) => r.status).sort(), [200, 200, 201]);
      const ids = new Set(await Promise.all(results.map(async (r) => (await r.json()).id)));
      assert.equal(ids.size, 1);

      const changed = await create(a.key, { ...body, amount: 300 }, once);
      assert.deepEqual([changed.status, (await changed.json()).code], [409, "idempotency_conflict"]);
      const other = await create(b.key, body, once);
      assert.equal(other.status, 201);
      assert.equal(ids.has((await other.json()).id), false);
    });

    it("gives simultaneous orders different amounts", async () => {
      const a = await shop("alpha");
      const orders = await Promise.all(
        Array.from({ length: 20 }, (_, i) => create(a.key, { amount: 70, title: `Order ${i}` }))
      );
      const amounts = await Promise.all(orders.map(async (r) => (await r.json()).payableAmount));
      assert.equal(new Set(amounts).size, 20);
    });

    it("gives different amounts when two processes run on one database", async () => {
      const { merchantId } = await shop("alpha");
      const script = path.join(tmp, "orders.ts");
      const module = JSON.stringify(path.join(repoRoot, "src/lib/sessions.ts").replace(/\\/g, "/"));
      fs.writeFileSync(
        script,
        `import { createPaymentSession } from ${module};
        (async () => {
          for (let i = 0; i < 20; i++) {
            await createPaymentSession({ merchantId: ${JSON.stringify(merchantId)}, amountEgp: 70, title: "Order" });
          }
        })().catch((err) => { console.error(err); process.exit(1); });`
      );
      const run = promisify(execFile);
      const tsx = path.join(repoRoot, "node_modules/tsx/dist/cli.mjs");
      await Promise.all([1, 2, 3].map(() => run(process.execPath, [tsx, script], { cwd: repoRoot })));
      const orders = await prisma.paymentSession.findMany({ where: { merchantId, title: "Order" } });
      assert.equal(orders.length, 60);
      assert.equal(new Set(orders.map((o) => o.payablePiasters)).size, 60);
    });

    it("keeps answering when many orders arrive at the same moment", async () => {
      const a = await shop("alpha");
      for (let round = 0; round < 3; round++) {
        await prisma.apiKey.updateMany({ data: { lastUsedAt: null } });
        const orders = await Promise.all(
          Array.from({ length: 30 }, (_, i) => create(a.key, { amount: 200 + round * 200, title: `Order ${i}` }))
        );
        assert.deepEqual([...new Set(orders.map((r) => r.status))], [201]);
      }
    });

    it("waits for a slow disk instead of losing the order", async () => {
      const a = await shop("alpha");
      const { PrismaClient } = await import("@prisma/client");
      const other = new PrismaClient();
      let locked = () => {};
      const ready = new Promise<void>((resolve) => (locked = resolve));
      const slow = other.$transaction(async (tx) => {
        await tx.$executeRaw`UPDATE "Merchant" SET "id" = "id"`;
        locked();
        await new Promise((resolve) => setTimeout(resolve, 6500));
      }, { timeout: 15_000 });
      await ready;
      const res = await create(a.key, { amount: 80, title: "Patient" });
      await slow;
      await other.$disconnect();
      assert.equal(res.status, 201);
    });

    it("never asks for the same amount twice, even for prices with piasters", async () => {
      const a = await shop("alpha");
      const prices = [90, 90.5, 90.5, 90.25, 90.99, 90, 90.5];
      const amounts = [];
      for (const [i, amount] of prices.entries()) {
        const order = await (await create(a.key, { amount, title: `Order ${i}` })).json();
        assert.ok(order.payableAmount > amount && order.payableAmount < amount + 1);
        amounts.push(order.payableAmount);
      }
      assert.equal(new Set(amounts).size, prices.length);
    });

    it("answers bad input with a clear 400, never a crash", async () => {
      const { key } = await shop("alpha");
      const good = { amount: 10, title: "x" };
      for (const bad of [
        {}, [], { ...good, amount: "10" }, { ...good, amount: -1 }, { ...good, amount: 1e9 },
        { ...good, title: 5 }, { ...good, title: "x".repeat(201) }, { ...good, orderRef: {} },
        { ...good, expiryMinutes: 1 }, { ...good, metadata: "x" }, { ...good, successUrl: "javascript:1" },
        { ...good, instapayLink: "javascript:1" }, { ...good, metadata: { x: "y".repeat(5000) } },
      ]) {
        const res = await create(key, bad);
        assert.deepEqual([res.status, (await res.json()).code], [400, "invalid_request"], JSON.stringify(bad).slice(0, 80));
      }
      const huge = await create(key, { ...good, description: "x".repeat(70_000) });
      assert.equal(huge.status, 413);
    });

    it("limits each API key and wrong keys", async () => {
      const a = await shop("alpha");
      const b = await shop("beta");
      const read = (key: string) => call("v1/sessions", { headers: { authorization: `Bearer ${key}` } });
      const codes = [];
      for (let i = 0; i < 121; i++) codes.push((await read(a.key)).status);
      assert.deepEqual([codes[119], codes[120]], [200, 429]);
      const limited = await read(a.key);
      assert.equal(limited.headers.get("retry-after"), "60");
      assert.equal((await read(b.key)).status, 200);
      const wrong = [];
      for (let i = 0; i < 31; i++) wrong.push((await read("nope")).status);
      assert.deepEqual([wrong[29], wrong[30]], [401, 429]);
    });

    it("pages through payments", async () => {
      const a = await shop("alpha");
      for (let i = 0; i < 4; i++) await create(a.key, { amount: 10 + i, title: `P${i}` });
      const headers = { authorization: `Bearer ${a.key}` };
      const page = async (query: string) =>
        (await routes["v1/sessions"].GET(
          new NextRequest(`http://localhost/api/v1/sessions?${query}`, { headers }), {} as never
        )).json();
      const first = await page("limit=3");
      const second = await page(`limit=3&cursor=${first.nextCursor}`);
      assert.deepEqual([first.data.length, second.data.length, second.nextCursor], [3, 2, null]);
      assert.equal(new Set([...first.data, ...second.data].map((s) => s.id)).size, 5);
      assert.equal((await page("status=NOPE")).code, "invalid_request");
    });

    it("cancels once and never a paid payment", async () => {
      const a = await shop("alpha");
      const cancel = () =>
        call("v1/sessions/[id]/cancel", {
          method: "POST",
          params: { id: a.session.id },
          headers: { authorization: `Bearer ${a.key}` },
        });
      assert.deepEqual([(await cancel()).status, (await cancel()).status], [200, 200]);
      await prisma.paymentSession.update({ where: { id: a.session.id }, data: { status: "PAID" } });
      assert.equal((await cancel()).status, 409);
    });

    it("tells the store when a payment expires, once", async () => {
      const a = await shop("alpha");
      await prisma.apiKey.update({ where: { id: a.apiKey.id }, data: { webhookUrl: "http://127.0.0.1:9/x" } });
      await prisma.paymentSession.update({ where: { id: a.session.id }, data: { expiresAt: new Date(0) } });
      await Promise.all([sessions.expireStaleSessions(), sessions.expireStaleSessions()]);
      const queued = await prisma.webhookDelivery.findMany({ where: { sessionId: a.session.id } });
      assert.deepEqual(queued.map((d) => [d.event, d.attempts]), [["payment.expired", 0]]);
    });

    it("accepts a proof of payment once, and only real images", async () => {
      const a = await shop("alpha");
      const params = { id: a.session.id };
      const submit = (body: unknown) => call("checkout/[id]", { method: "POST", params, body });
      await Promise.all([1, 2, 3].map(() => submit({ transactionRef: "501087662186" })));
      assert.equal(await statusOf(a.session.id), "UNDER_REVIEW");
      const again = await (await submit({ transactionRef: "501087662186" })).json();
      assert.equal(again.message, "Already submitted");

      const form = new FormData();
      form.set("receipt", new File(["<script>"], "r.png", { type: "image/png" }));
      const res = await routes["checkout/[id]"].POST(
        new NextRequest("http://localhost/x", { method: "POST", body: form }),
        { params: Promise.resolve(params) } as never
      );
      assert.equal(res.status, 400);
    });

    it("refuses dashboard changes sent from another site", async () => {
      const { middleware } = await import("../../middleware");
      const send = (path: string, site: string, method = "POST") =>
        middleware(new NextRequest(`http://localhost${path}`, { method, headers: { "sec-fetch-site": site } }));
      assert.equal(send("/api/admin/settings", "cross-site").status, 403);
      assert.equal(send("/api/platform/open", "same-site").status, 403);
      assert.equal(send("/api/admin/settings", "same-origin").status, 200);
      assert.equal(send("/api/v1/sessions", "cross-site").status, 200);
      const page = send("/dashboard", "none", "GET").headers;
      assert.match(page.get("content-security-policy") ?? "", /frame-ancestors 'none'/);
      assert.equal(page.get("x-content-type-options"), "nosniff");
    });
  });

  describe("accounts", () => {
    const form = {
      name: "New shop",
      contactName: "Mona",
      phone: "01012345678",
      email: "Mona@Shop.test",
      password: PASSWORD,
    };

    it("keeps a new account closed until the operator approves it", async () => {
      assert.equal((await call("signup", { method: "POST", body: form })).status, 201);
      const again = await call("signup", { method: "POST", body: form });
      assert.equal(again.status, 201, "a known email is not revealed");
      assert.equal(await prisma.merchant.count(), 1);

      const waiting = await login(form.email, PASSWORD);
      assert.deepEqual([waiting.status, cookieOf(waiting)], [403, ""]);
      assert.equal((await login(form.email, "wrong password")).status, 401);

      const { id } = await prisma.merchant.findFirstOrThrow();
      const cookie = await operator();
      const approve = { method: "PATCH", body: { action: "approve" }, params: { id } };
      assert.equal((await call("platform/merchants/[id]", approve)).status, 401);
      assert.equal((await call("platform/merchants/[id]", { ...approve, cookie })).status, 200);
      assert.equal((await login("mona@shop.test", PASSWORD)).status, 200);
      const decline = await call("platform/merchants/[id]", { method: "DELETE", params: { id }, cookie });
      assert.equal(decline.status, 409, "an approved merchant is never deleted");
    });

    it("checks signup details", async () => {
      for (const bad of [{ email: "x" }, { phone: "abc" }, { name: " " }, { password: "short" }]) {
        const res = await call("signup", { method: "POST", body: { ...form, ...bad } });
        assert.equal(res.status, 400);
        visitor++;
      }
      assert.equal(await prisma.merchant.count(), 0);
    });

    it("gives merchants no operator access", async () => {
      const a = await shop("alpha");
      const { cookie } = a;
      const statuses = [
        await call("platform/merchants", { cookie }),
        await call("platform/merchants", { cookie, method: "POST", body: { name: "x" } }),
        await call("platform/merchants/[id]", { cookie, method: "PATCH", body: { action: "suspend" }, params: { id: a.merchantId } }),
        await call("platform/open", { cookie, method: "POST", body: { merchantId: a.merchantId } }),
      ].map((r) => r.status);
      assert.deepEqual(statuses, [401, 401, 401, 401]);

      // A changed cookie is refused.
      const [name, token] = cookie.split("=");
      const payload = JSON.parse(Buffer.from(token.split(".")[0], "base64url").toString());
      const forged = Buffer.from(JSON.stringify({ ...payload, role: "operator" })).toString("base64url");
      const res = await call("platform/merchants", { cookie: `${name}=${forged}.${token.split(".")[1]}` });
      assert.equal(res.status, 401);
    });

    it("stops everything of a suspended merchant at once", async () => {
      const a = await shop("alpha");
      const cookie = await operator();
      const set = (action: string) =>
        call("platform/merchants/[id]", { method: "PATCH", body: { action }, params: { id: a.merchantId }, cookie });
      const check = async () => [
        (await call("admin/overview", { cookie: a.cookie })).status,
        (await login(a.email, PASSWORD)).status,
        (await call("v1/sessions", { headers: { authorization: `Bearer ${a.key}` } })).status,
        (await call("checkout/[id]", { params: { id: a.session.id } })).status,
        (await call("buttons/[id]", { params: { id: a.button.id } })).status,
        (await call("device/heartbeat", { method: "POST", body: {}, headers: { authorization: `Bearer ${a.paired.token}` } })).status,
      ];
      await set("suspend");
      // 403 for the phone: 401 would make it forget its connection.
      assert.deepEqual(await check(), [401, 403, 401, 404, 404, 403]);
      await set("approve");
      assert.deepEqual(await check(), [200, 200, 200, 200, 200, 200]);
    });

    it("names the seller in a payment link's title only while the account is active", async () => {
      const m = await merchants.createMerchant({ name: "Lotus", status: "ACTIVE", ipaAddress: "lotus@instapay" });
      const order = await sessions.createPaymentSession({ merchantId: m.id, title: "Lamp", amountEgp: 100 });
      assert.equal(await merchants.merchantNameForPayment(order.id), "Lotus");
      assert.equal(await merchants.merchantNameForPayment("cs_missing"), null);
      await prisma.merchant.update({ where: { id: m.id }, data: { status: "SUSPENDED" } });
      assert.equal(await merchants.merchantNameForPayment(order.id), null);
    });

    it("lets the operator work in the merchant they opened, and in no other", async () => {
      const a = await shop("alpha");
      await shop("beta");
      const cookie = await operator();
      assert.equal((await call("admin/overview", { cookie })).status, 409);
      const opened = cookieOf(await call("platform/open", { method: "POST", cookie, body: { merchantId: a.merchantId } }));
      const json = JSON.stringify(await (await call("admin/overview", { cookie: opened })).json());
      assert.match(json, /alpha order/);
      assert.equal(json.includes("beta"), false);
    });

    it("signs other devices out when the password changes", async () => {
      const a = await shop("alpha");
      const change = (current: string) =>
        call("admin/password", { method: "POST", cookie: a.cookie, body: { current, next: "another password" } });
      assert.equal((await change("wrong")).status, 400);
      const fresh = cookieOf(await change(PASSWORD));
      assert.equal((await call("admin/overview", { cookie: a.cookie })).status, 401);
      assert.equal((await call("admin/overview", { cookie: fresh })).status, 200);

      const reset = await call("platform/merchants/[id]", {
        method: "PATCH", body: { action: "reset-password" }, params: { id: a.merchantId }, cookie: await operator(),
      });
      const { password } = await reset.json();
      assert.equal((await call("admin/overview", { cookie: fresh })).status, 401);
      assert.equal((await login(a.email, password)).status, 200);
    });

    it("limits password guessing", async () => {
      const codes = [];
      for (let i = 0; i < 9; i++) codes.push((await login("nobody@shop.test", "guess")).status);
      assert.deepEqual([codes[7], codes[8]], [401, 429]);
    });

    it("needs an InstaPay address before taking orders", async () => {
      const { id } = await merchants.createMerchant({ name: "Empty", status: "ACTIVE" });
      await assert.rejects(
        sessions.createPaymentSession({ merchantId: id, amountEgp: 10, title: "x" }),
        /InstaPay address/
      );
    });
  });

  describe("single installation", () => {
    it("works alone, with no approval and no operator pages", async () => {
      env.GATEWAY_MODE = "single";
      try {
        const res = await login(OPERATOR.username, OPERATOR.password);
        assert.equal((await res.json()).next, "/dashboard");
        const cookie = cookieOf(res);
        assert.equal((await call("admin/overview", { cookie })).status, 200);
        assert.equal((await prisma.merchant.findFirstOrThrow()).status, "ACTIVE");
        assert.equal((await call("signup", { method: "POST", body: {} })).status, 404);
        assert.equal((await call("platform/merchants", { cookie })).status, 401);
      } finally {
        env.GATEWAY_MODE = "hosted";
      }
    });
  });
});

describe("where webhooks may go", () => {
  it("recognises addresses that are not public", () => {
    for (const ip of ["127.0.0.1", "10.0.0.5", "172.18.0.2", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "::1", "fd00::1", "fe80::1", "::ffff:127.0.0.1", "2002:7f00:1::", "nonsense"]) {
      assert.equal(isPublicAddress(ip), false, ip);
    }
    for (const ip of ["8.8.8.8", "172.32.0.1", "2606:4700::1111"]) assert.equal(isPublicAddress(ip), true, ip);
  });

  it("allows only public https addresses in production", async () => {
    const env = process.env as Record<string, string | undefined>;
    const saved = env.NODE_ENV;
    env.NODE_ENV = "production";
    try {
      for (const url of ["http://shop.com/x", "https://127.0.0.1/x", "https://2130706433/x", "https://[::1]/x", "https://u:p@shop.com", "file:///etc/passwd"]) {
        assert.notEqual(webhookUrlProblem(url), null, url);
      }
      assert.equal(webhookUrlProblem("https://shop.com/x"), null);
      // A name that points inside is caught when connecting.
      const { postWebhook } = await import("../outbound");
      await assert.rejects(postWebhook("https://localhost/x", {}, "{}"), /public address/);
    } finally {
      if (saved === undefined) delete env.NODE_ENV;
      else env.NODE_ENV = saved;
    }
  });
});
