import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { DOC_SLUGS, EXAMPLE_URL, readDoc } from "../docs";
import { openApiDocument } from "../openapi";
import { SESSION_STATUSES, apiSession } from "../api-session";
import { signWebhookPayload } from "../webhooks";

const read = (lang: string, slug: string) => fs.readFileSync(path.join("docs", lang, `${slug}.md`), "utf8");
const blocks = (text: string) => [...text.matchAll(/```(\w+)\n([\s\S]*?)```/g)].map((m) => ({ language: m[1], code: m[2] }));

describe("documentation", () => {
  it("has every page in both languages, with the same sections and working links", () => {
    for (const lang of ["ar", "en"]) {
      assert.deepEqual(fs.readdirSync(path.join("docs", lang)).sort(), DOC_SLUGS.map((s) => `${s}.md`).sort());
    }
    for (const slug of DOC_SLUGS) {
      const shape = (lang: string) => (read(lang, slug).match(/^#{1,3} |^```\w+|^\| ---/gm) ?? []).join();
      assert.equal(shape("ar"), shape("en"), slug);
      for (const lang of ["ar", "en"]) {
        for (const [, target] of read(lang, slug).matchAll(/\]\(([a-z]+)\.md\)/g)) {
          assert.ok(DOC_SLUGS.includes(target), `${lang}/${slug} links to ${target}`);
        }
      }
    }
  });

  it("puts the gateway's own address in the examples", async () => {
    const page = await readDoc("api", "en", "https://pay.shop.test");
    assert.ok(page?.includes("https://pay.shop.test/api/v1/sessions"));
    assert.ok(!page?.includes(EXAMPLE_URL));
    assert.equal(await readDoc("../../README", "en", ""), null);
  });

  it("describes the answers the API really gives", () => {
    const now = new Date();
    const answer = Object.keys(
      apiSession({ amountPiasters: 1, payablePiasters: 1, expiresAt: now, createdAt: now } as never, "")
    );
    const { schemas } = openApiDocument(EXAMPLE_URL).components;
    assert.deepEqual(Object.keys(schemas.Payment.properties).sort(), [...answer].sort());
    for (const lang of ["ar", "en"]) {
      const text = read(lang, "api");
      const example = blocks(text).find((b) => b.language === "json" && b.code.includes("checkoutUrl"));
      assert.deepEqual(Object.keys(JSON.parse(example!.code)).sort(), [...answer].sort());
      for (const name of [...SESSION_STATUSES, ...Object.keys(schemas.NewPayment.properties)]) {
        assert.ok(text.includes(`\`${name}\``), `${lang}: ${name}`);
      }
    }
  });

  it("shows a signature check that accepts the gateway and nobody else", async () => {
    const sample = blocks(read("en", "webhooks")).find((b) => b.language === "js")!.code;
    const handler = sample.slice(sample.indexOf("async (req, res)"), sample.lastIndexOf(");"));
    const paid: unknown[] = [];
    const check = new Function("crypto", "markOrderPaid", "process", `return ${handler}`)(
      crypto,
      (...args: unknown[]) => paid.push(args),
      { env: { INSTAPAY_WEBHOOK_SECRET: "whsec_test" } }
    );
    const body = JSON.stringify({ type: "payment.paid", data: { orderRef: "1050", amount: 450 } });
    const call = async (signature: string, sent = body) => {
      let status = 0;
      await check({ body: Buffer.from(sent), get: () => signature }, { sendStatus: (s: number) => (status = s) });
      return status;
    };
    const signature = signWebhookPayload(body, "whsec_test");
    assert.equal(await call(signature), 200);
    assert.deepEqual(paid, [["1050", 450]]);
    assert.equal(await call(signature, body.replace("450", "451")), 400);
    assert.equal(await call(signWebhookPayload(body, "other")), 400);
    assert.equal(await call(""), 400);
  });
});
