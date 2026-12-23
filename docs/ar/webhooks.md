# الإشعارات (Webhooks)

لما حالة عملية تتغير، البوابة بتبعت `POST` لعنوان على موقعك. ده أسرع وأضمن من إنك تسأل الـAPI كل شوية.

## التجهيز

1. اعمل صفحة على موقعك تستقبل `POST`، وعنوانها `https://`.
2. اكتب عنوانها جنب المفتاح في **لوحة التحكم > الـAPI والإشعارات**.
3. انسخ **سر التوقيع** (بيبدأ بـ`whsec_`) واحفظه على السيرفر.
4. دوس **جرّبه**. هيوصلك إشعار نوعه `webhook.test`.

الإشعارات بتتبعت للعمليات اللي اتعملت بالمفتاح ده بس. روابط الدفع اللي بتعملها من لوحة التحكم ملهاش إشعارات.

## شكل الإشعار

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

| النوع | امتى |
| --- | --- |
| `payment.paid` | الفلوس وصلت. سلّم الأوردر |
| `payment.under_review` | فيه تحويل مستني موافقة التاجر |
| `payment.rejected` | التاجر ملقاش التحويل |
| `payment.expired` | الوقت خلص من غير دفع |
| `payment.cancelled` | موقعك لغى العملية |
| `webhook.test` | تجربة من لوحة التحكم |

## راجع التوقيع

أي حد يعرف عنوان الصفحة يقدر يبعتلها. التوقيع هو اللي بيثبت إن الإشعار من البوابة. احسب HMAC-SHA256 بالسر على `t` وبعدها نقطة وبعدها نص الطلب زي ما وصل بالظبط، وقارنه بـ`v1`. وارفض أي إشعار عدّى عليه أكتر من 5 دقايق.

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

استخدم نص الطلب الأصلي قبل ما تحوّله لـJSON. لو حوّلته ورجّعته نص، التوقيع مش هيطابق.

## الرد وإعادة المحاولة

- رد بأي كود `2xx` في أقل من 8 ثواني. الشغل الطويل اعمله بعد الرد.
- أي رد تاني بيتحسب فشل، حتى التحويل `301` و`302`.
- البوابة بتحاول تاني بعد 1 و5 و30 و120 و360 دقيقة، وبعدها بتقف. تقدر تعيد الإرسال من لوحة التحكم.

## خلّي صفحتك تستحمل التكرار

- نفس الإشعار ممكن يوصل أكتر من مرة. احفظ `id` وتجاهل المكرر.
- الترتيب مش مضمون. `payment.paid` ممكن ييجي بعد `payment.expired` لو رسالة البنك اتأخرت، وساعتها الأوردر مدفوع.
- بعد `payment.paid` تجاهل أي حالة تانية لنفس العملية.
- قارن `amount` بقيمة الأوردر عندك قبل التسليم.

## التجربة على جهازك

لو البوابة وموقعك الاتنين على جهازك، استخدم `http://localhost:4000/instapay` عادي وقت التطوير. لو البوابة على سيرفر، مش هتوصل لـ`localhost` بتاعك. استخدم أداة زي `cloudflared tunnel` أو `ngrok` تديك عنوان `https://` مؤقت.
