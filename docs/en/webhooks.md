# Webhooks

When a payment changes, the gateway sends a `POST` to an address on your site. It is faster and more reliable than asking the API repeatedly.

## Set up

1. Add a page to your site that accepts `POST` on an `https://` address.
2. Enter that address next to your key under **Dashboard > API and webhooks**.
3. Copy the **signing secret** (it starts with `whsec_`) and keep it on your server.
4. Press **Test it**. You receive an event of type `webhook.test`.

Webhooks cover only payments created with that key. Payment links you make in the dashboard send none.

## What arrives

```http
POST https://shop.example/instapay
Content-Type: application/json
X-InstaPay-Event: payment.paid
X-InstaPay-Signature: t=1798221000,v1=5f8a...

{
  "id": "evt_4b0c7d2f91aa",
  "type": "payment.paid",
  "createdAt": "2026-12-25T18:10:00.000Z",
  "data": {
    "sessionId": "cs_1f16926f578ee69740",
    "orderRef": "1050",
    "title": "Order 1050",
    "status": "PAID",
    "amount": 450,
    "payableAmount": 450.17,
    "currency": "EGP",
    "verificationMethod": "APP_AUTO",
    "senderIpa": "ahmed@instapay",
    "transactionRef": "501087662186",
    "paidAt": "2026-12-25T18:10:00.000Z",
    "metadata": { "cartId": 77 }
  }
}
```

| Type | When |
| --- | --- |
| `payment.paid` | The money arrived. Deliver the order |
| `payment.under_review` | A transfer waits for the merchant's approval |
| `payment.rejected` | The merchant did not find the transfer |
| `payment.expired` | Time ran out without payment |
| `payment.cancelled` | Your site cancelled the payment |
| `webhook.test` | A test from the dashboard |

## Check the signature

Anyone who knows your page's address can post to it. The signature proves the event came from the gateway. Compute HMAC-SHA256 with the secret over `t`, a dot, and the request body exactly as received, then compare it with `v1`. Refuse events older than 5 minutes.

### Node.js

```js
import crypto from "node:crypto";
import express from "express";

const app = express();

app.post("/instapay", express.raw({ type: "application/json" }), async (req, res) => {
  const body = req.body.toString("utf8");
  const parts = Object.fromEntries(
    (req.get("X-InstaPay-Signature") ?? "").split(",").map((part) => part.split("="))
  );
  const expected = crypto
    .createHmac("sha256", process.env.INSTAPAY_WEBHOOK_SECRET)
    .update(`${parts.t}.${body}`)
    .digest("hex");
  const isFresh = Math.abs(Date.now() / 1000 - Number(parts.t)) <= 300;
  const isGenuine =
    parts.v1?.length === expected.length &&
    crypto.timingSafeEqual(Buffer.from(parts.v1), Buffer.from(expected));
  if (!isFresh || !isGenuine) return res.sendStatus(400);

  const event = JSON.parse(body);
  if (event.type === "payment.paid") {
    await markOrderPaid(event.data.orderRef, event.data.amount);
  }
  res.sendStatus(200);
});
```

### PHP

```php
$body = file_get_contents("php://input");
parse_str(str_replace(",", "&", $_SERVER["HTTP_X_INSTAPAY_SIGNATURE"] ?? ""), $parts);
$expected = hash_hmac("sha256", ($parts["t"] ?? "") . "." . $body, getenv("INSTAPAY_WEBHOOK_SECRET"));
$isFresh = abs(time() - (int) ($parts["t"] ?? 0)) <= 300;

if (!$isFresh || !hash_equals($expected, $parts["v1"] ?? "")) {
    http_response_code(400);
    exit;
}

$event = json_decode($body, true);
if ($event["type"] === "payment.paid") {
    mark_order_paid($event["data"]["orderRef"], $event["data"]["amount"]);
}
http_response_code(200);
```

### Python

```python
import hashlib
import hmac
import os
import time

from flask import Flask, request

app = Flask(__name__)


@app.post("/instapay")
def instapay():
    body = request.get_data()
    header = request.headers.get("X-InstaPay-Signature", "")
    parts = dict(part.split("=", 1) for part in header.split(",") if "=" in part)
    signed = parts.get("t", "").encode() + b"." + body
    expected = hmac.new(
        os.environ["INSTAPAY_WEBHOOK_SECRET"].encode(), signed, hashlib.sha256
    ).hexdigest()
    is_fresh = abs(time.time() - int(parts.get("t") or 0)) <= 300
    if not is_fresh or not hmac.compare_digest(expected, parts.get("v1", "")):
        return "", 400

    event = request.get_json()
    if event["type"] == "payment.paid":
        mark_order_paid(event["data"]["orderRef"], event["data"]["amount"])
    return "", 200
```

Use the raw request body, before parsing it. Parsing it and writing it back as JSON changes the text and breaks the signature.

## Answering and retries

- Answer with any `2xx` status within 8 seconds. Do long work afterwards.
- Anything else counts as a failure, including `301` and `302` redirects.
- The gateway tries again after 1, 5, 30, 120 and 360 minutes, then stops. You can resend from the dashboard.

## Expect repeats

- The same event can arrive more than once. Store its `id` and ignore repeats.
- Order is not guaranteed. `payment.paid` can follow `payment.expired` when the bank's message was late, and the order is then paid.
- After `payment.paid`, ignore any other status for that payment.
- Compare `amount` with your order's total before delivering.

## Testing on your computer

If the gateway and your site both run on your computer, `http://localhost:4000/instapay` works during development. A gateway on a server cannot reach your `localhost`; use a tool such as `cloudflared tunnel` or `ngrok` to get a temporary `https://` address.
