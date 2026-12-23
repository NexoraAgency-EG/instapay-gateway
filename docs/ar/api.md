# مرجع الـAPI

الـAPI بيخلّي نظامك يعمل مدفوعات ويعرف حالتها. كل الطلبات والردود JSON، والمبالغ بالجنيه المصري.

عنوان البوابة بتاعك:

```text
https://gateway.example.com
```

لو البوابة متثبّتة عندك، استخدم عنوانك أنت، زي `http://localhost:3000` وقت التجربة. باقي الشرح زي ما هو.

## شكل الربط

1. موقعك يعمل عملية دفع بالـAPI وياخد `checkoutUrl`.
2. موقعك يحوّل العميل على الرابط ده.
3. لما الدفع يتأكد، البوابة تبعت لموقعك [إشعار](webhooks.md) `payment.paid`.
4. موقعك يراجع التوقيع ويسلّم الأوردر.

> العميل بيرجع على `successUrl` بعد الدفع، بس أي حد يقدر يفتح الرابط ده بإيده. متسلّمش الأوردر غير بعد الإشعار، أو بعد ما تسأل الـAPI عن الحالة.

## المفتاح

اعمله من **لوحة التحكم > الـAPI والإشعارات**. بيظهر مرة واحدة، وبيتبعت مع كل طلب:

```http
Authorization: Bearer ipg_live_xxxxxxxx
```

احتفظ بالمفتاح على السيرفر. متحطهوش في JavaScript بتاع المتصفح ولا في تطبيق موبايل. كل مفتاح بيشوف العمليات اللي اتعملت بيه هو بس، فاعمل مفتاح لكل موقع. لو مفتاح اتسرّب، أوقفه من لوحة التحكم واعمل غيره.

## اعمل عملية دفع

```http
POST /api/v1/sessions
Authorization: Bearer ipg_live_xxxxxxxx
Idempotency-Key: order-1050
Content-Type: application/json

{
  "amount": 450,
  "title": "Order 1050",
  "orderRef": "1050",
  "successUrl": "https://shop.example/orders/1050",
  "metadata": { "cartId": 77 }
}
```

| الحقل | النوع | |
| --- | --- | --- |
| `amount` | رقم | مطلوب. بالجنيه، من 0.01 لـ1,000,000. رقم مش نص |
| `title` | نص | مطلوب. بيظهر للعميل. لحد 200 حرف |
| `description` | نص | سطر توضيح تحت العنوان. لحد 1,000 |
| `orderRef` | نص | رقم الأوردر عندك. لحد 100 |
| `customerName` | نص | بيظهر في لوحة التحكم. الأطول من 100 بيتقص |
| `customerEmail` | نص | الأطول من 200 بيتقص |
| `customerPhone` | نص | الأطول من 30 بيتقص |
| `successUrl` | رابط | زرار الرجوع بعد الدفع. لحد 2,000 |
| `cancelUrl` | رابط | زرار الإلغاء. لحد 2,000 |
| `expiryMinutes` | رقم صحيح | من 5 لـ1440. لو مش موجود، بيتاخد من الإعدادات |
| `instapayLink` | رابط | رابط InstaPay مختلف للعملية دي. لحد 500 |
| `metadata` | كائن | أي بيانات تحب ترجعلك في الإشعار. لحد 4,000 حرف |

الرد `201`:

```json
{
  "id": "cs_1f16926f578ee69740",
  "status": "PENDING",
  "orderRef": "1050",
  "title": "Order 1050",
  "amount": 450,
  "payableAmount": 450.17,
  "currency": "EGP",
  "checkoutUrl": "https://gateway.example.com/pay/cs_1f16926f578ee69740",
  "verificationMethod": null,
  "senderIpa": null,
  "transactionRef": null,
  "metadata": { "cartId": 77 },
  "paidAt": null,
  "expiresAt": "2026-12-25T18:30:00.000Z",
  "createdAt": "2026-12-25T18:00:00.000Z"
}
```

`payableAmount` هو اللي العميل هيحوّله، وبيزيد عن `amount` بقروش بتميّز الأوردر. في حساباتك استخدم `amount`.

## منع التكرار

لو الاتصال قطع بعد ما بعت الطلب، مش هتعرف العملية اتعملت ولا لأ. ابعت `Idempotency-Key` ثابت لكل أوردر، زي `order-1050`، وكرر الطلب براحتك:

- نفس المفتاح ونفس البيانات: بترجع نفس العملية بحالتها دلوقتي، والرد `200` ومعاه `Idempotent-Replayed: true`.
- نفس المفتاح وبيانات مختلفة: الرد `409` وكود `idempotency_conflict`.

لو العميل عايز يدفع نفس الأوردر من جديد بعد ما وقته خلص، استخدم مفتاح جديد، زي `order-1050-2`.

## اعرف حالة عملية

```http
GET /api/v1/sessions/{id}
```

الرد زي رد الإنشاء، وبعد الدفع بيتملي `verificationMethod` و`senderIpa` و`transactionRef` و`paidAt`.

| الحالة | معناها |
| --- | --- |
| `PENDING` | مستني العميل يحوّل |
| `UNDER_REVIEW` | فيه بيانات تحويل ومستنية موافقة التاجر |
| `PAID` | الفلوس وصلت. نهائية ومش بتتغير |
| `REJECTED` | التاجر ملقاش التحويل. العميل يقدر يبعت بياناته تاني |
| `EXPIRED` | الوقت خلص. لو رسالة البنك وصلت متأخرة، ممكن تتحول لـ`PAID` |
| `CANCELLED` | موقعك لغاها |

`verificationMethod` بيقول اتأكدت إزاي: `APP_AUTO` أو `SMS_AUTO` أو `RECEIPT_OCR` أو `TELEGRAM` أو `ADMIN_MANUAL`.

## كل العمليات

```http
GET /api/v1/sessions?status=PAID&limit=50
```

بترجع الأحدث الأول. كل الاختيارات دي اختيارية:

| الاختيار | |
| --- | --- |
| `status` | حالة من الجدول اللي فوق |
| `orderRef` | رقم الأوردر عندك |
| `limit` | من 1 لـ100، والافتراضي 50 |
| `cursor` | قيمة `nextCursor` من الصفحة اللي قبلها |

```json
{
  "data": [{ "id": "cs_...", "status": "PAID" }],
  "nextCursor": "cs_..."
}
```

`nextCursor` بيبقى `null` في آخر صفحة.

## الغي عملية

```http
POST /api/v1/sessions/{id}/cancel
```

بترجع العملية بعد الإلغاء. عملية اتدفعت مش بتتلغي، والرد بيكون `409` وكود `already_paid`. الإلغاء مش بيرجّع فلوس. لو العميل كان حوّل، رجّعله من تطبيق البنك.

## سجّل عنوان الإشعارات

```http
PUT /api/v1/webhook
Content-Type: application/json

{ "url": "https://shop.example/instapay" }
```

بيرجع `webhookSecret` اللي بتراجع بيه التوقيع. تقدر تعمل نفس الحاجة من لوحة التحكم. التفاصيل في [الإشعارات](webhooks.md).

## حالة البوابة

```http
GET /api/health
```

مش محتاج مفتاح. بيرجع `200` لو البوابة شغالة و`503` لو قاعدة البيانات مش متاحة. مناسب لخدمات المراقبة.

## الأخطاء

كل خطأ فيه `error` للقراءة و`code` ثابت تعتمد عليه في الكود:

```json
{ "error": "Field 'title' is required", "code": "invalid_request" }
```

| الرد | `code` | تعمل إيه |
| --- | --- | --- |
| 400 | `invalid_request` | صلّح الطلب. `error` بيقول الحقل |
| 401 | `unauthorized` | راجع المفتاح، وإنه مش موقوف |
| 404 | `not_found` | العملية مش موجودة للمفتاح ده |
| 409 | `idempotency_conflict` | مفتاح تكرار مستخدم لأوردر تاني |
| 409 | `already_paid` | العملية اتدفعت |
| 413 | `too_large` | الطلب أكبر من 64 كيلوبايت |
| 429 | `rate_limited` | استنى عدد الثواني اللي في `Retry-After` وكرر |
| 500 | `server_error` | كرر بعد شوية بنفس `Idempotency-Key` |

## الحدود

- 120 طلب في الدقيقة لكل مفتاح.
- 30 محاولة بمفتاح غلط في الدقيقة لكل عنوان IP.
- 1,200 طلب في الدقيقة لكل عنوان IP على البوابة كلها.

متسألش عن الحالة كل ثانية. اعتمد على الإشعارات، واسأل بس لو الإشعار اتأخر.

## أمثلة كاملة

### curl

```bash
curl -X POST https://gateway.example.com/api/v1/sessions \
  -H "Authorization: Bearer $INSTAPAY_API_KEY" \
  -H "Idempotency-Key: order-1050" \
  -H "Content-Type: application/json" \
  -d '{"amount": 450, "title": "Order 1050", "orderRef": "1050"}'
```

### Node.js

```js
const res = await fetch("https://gateway.example.com/api/v1/sessions", {
  method: "POST",
  headers: {
    Authorization: `Bearer ${process.env.INSTAPAY_API_KEY}`,
    "Content-Type": "application/json",
    "Idempotency-Key": `order-${order.id}`,
  },
  body: JSON.stringify({
    amount: order.total,
    title: `Order ${order.id}`,
    orderRef: String(order.id),
    successUrl: `https://shop.example/orders/${order.id}`,
  }),
});
const payment = await res.json();
if (!res.ok) throw new Error(payment.error);
redirect(payment.checkoutUrl);
```

### PHP

```php
$request = curl_init("https://gateway.example.com/api/v1/sessions");
curl_setopt_array($request, [
    CURLOPT_POST => true,
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_TIMEOUT => 15,
    CURLOPT_HTTPHEADER => [
        "Authorization: Bearer " . getenv("INSTAPAY_API_KEY"),
        "Content-Type: application/json",
        "Idempotency-Key: order-" . $order["id"],
    ],
    CURLOPT_POSTFIELDS => json_encode([
        "amount" => (float) $order["total"],
        "title" => "Order " . $order["id"],
        "orderRef" => (string) $order["id"],
    ]),
]);
$payment = json_decode(curl_exec($request), true);
if (curl_getinfo($request, CURLINFO_HTTP_CODE) >= 400) {
    throw new Exception($payment["error"]);
}
header("Location: " . $payment["checkoutUrl"]);
```

### Python

```python
import os
import requests

res = requests.post(
    "https://gateway.example.com/api/v1/sessions",
    headers={
        "Authorization": f"Bearer {os.environ['INSTAPAY_API_KEY']}",
        "Idempotency-Key": f"order-{order.id}",
    },
    json={
        "amount": float(order.total),
        "title": f"Order {order.id}",
        "orderRef": str(order.id),
    },
    timeout=15,
)
payment = res.json()
if not res.ok:
    raise RuntimeError(payment["error"])
checkout_url = payment["checkoutUrl"]
```

## ملف OpenAPI

الملف [openapi.json](https://gateway.example.com/openapi.json) بيوصف كل اللي فوق. استورده في Postman أو Insomnia، أو اعمل منه مكتبة للغة بتاعتك.
