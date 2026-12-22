import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { parseIncomingPaymentMessage } from "../sms-parser";
import { egpToPiasters, piastersToEgp, pickUniqueSuffix } from "../money";
import { signWebhookPayload, verifyWebhookSignature } from "../webhooks";
import { normalizeInstapayLink } from "../sessions";

describe("money utilities", () => {
  it("converts between EGP and integer piasters safely", () => {
    assert.equal(egpToPiasters(450.17), 45017);
    assert.equal(piastersToEgp(45017), 450.17);
  });

  it("picks an unused unique piaster suffix", () => {
    const used = new Set([1, 2, 3]);
    const suffix = pickUniqueSuffix(used);
    assert.ok(suffix >= 1 && suffix <= 99);
    assert.equal(used.has(suffix), false);
  });
});

describe("Egyptian bank & InstaPay SMS parser", () => {
  it("parses Arabic InstaPay credit SMS with reference and sender IPA", () => {
    const msg =
      "تم إضافة مبلغ 450.17 جم إلى حسابك عبر انستاباي InstaPay من ahmed@instapay رقم مرجعي IPN992837465";
    const parsed = parseIncomingPaymentMessage(msg, "CIB-EG");
    assert.equal(parsed.isCredit, true);
    assert.equal(parsed.isInstaPayRelated, true);
    assert.equal(parsed.amountPiasters, 45017);
    assert.equal(parsed.reference, "IPN992837465");
    assert.equal(parsed.senderIpa, "ahmed@instapay");
    assert.equal(parsed.confidence, "HIGH");
  });

  it("parses Arabic-Indic numerals", () => {
    const msg = "تم استلام مبلغ ١٢٥٠٫٢٥ جنيه عبر انستاباي رقم العملية 7738291045";
    const parsed = parseIncomingPaymentMessage(msg, "NBE");
    assert.equal(parsed.isCredit, true);
    assert.equal(parsed.amountPiasters, 125025);
    assert.equal(parsed.reference, "7738291045");
  });

  it("parses English bank credit SMS", () => {
    const msg =
      "Your account has been credited with EGP 1,200.42 via InstaPay from salma@instapay. Ref: IPN4928173645";
    const parsed = parseIncomingPaymentMessage(msg, "QNB");
    assert.equal(parsed.isCredit, true);
    assert.equal(parsed.amountPiasters, 120042);
    assert.equal(parsed.reference, "IPN4928173645");
    assert.equal(parsed.senderIpa, "salma@instapay");
  });

  it("rejects outgoing debit notifications", () => {
    const msg = "تم خصم مبلغ 500.00 جم من حسابك تحويل عبر انستاباي";
    const parsed = parseIncomingPaymentMessage(msg, "CIB-EG");
    assert.equal(parsed.isCredit, false);
  });
});

describe("HMAC webhook signatures", () => {
  it("signs and verifies valid payload and rejects tampering", () => {
    const secret = "whsec_test_secret_12345";
    const payload = JSON.stringify({ event: "payment.paid", amount: 450.17 });
    const ts = Math.floor(Date.now() / 1000);
    const sig = signWebhookPayload(payload, secret, ts);

    assert.equal(verifyWebhookSignature(payload, sig, secret), true);
    assert.equal(verifyWebhookSignature(payload + " ", sig, secret), false);
    assert.equal(verifyWebhookSignature(payload, sig, "wrong_secret"), false);
  });
});

describe("InstaPay link normalization", () => {
  it("accepts https ipn.eg links and prepends https when omitted", () => {
    assert.equal(
      normalizeInstapayLink("https://ipn.eg/S/nexora/instapay/123"),
      "https://ipn.eg/S/nexora/instapay/123"
    );
    assert.equal(
      normalizeInstapayLink("ipn.eg/S/nexora/instapay/123"),
      "https://ipn.eg/S/nexora/instapay/123"
    );
    assert.equal(normalizeInstapayLink(""), null);
    assert.throws(() => normalizeInstapayLink("javascript:alert(1)"));
  });
});
