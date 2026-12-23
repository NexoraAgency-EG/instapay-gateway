# API reference

The API lets your system create payments and learn their status. Requests and responses are JSON, and amounts are in Egyptian pounds.

Your gateway's address:

```text
https://gateway.example.com
```

If you installed the gateway yourself, use your own address, such as `http://localhost:3000` while testing. Everything else is the same.

## How it fits together

1. Your site creates a payment and receives a `checkoutUrl`.
2. Your site sends the customer to that address.
3. When the payment is confirmed, the gateway sends your site a `payment.paid` [webhook](webhooks.md).
4. Your site checks the signature and delivers the order.

> Customers return to `successUrl` after paying, but anyone can open that address by hand. Deliver only after the webhook, or after asking the API for the status.

## API key

Create one under **Dashboard > API and webhooks**. It is shown once and goes with every request:

```http
Authorization: Bearer ipg_live_xxxxxxxx
```

Keep the key on your server, never in browser JavaScript or a mobile app. A key sees only the payments it created, so make one per site. If a key leaks, disable it in the dashboard and create another.

## Create a payment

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

| Field | Type | |
| --- | --- | --- |
| `amount` | number | Required. In EGP, 0.01 to 1,000,000. A number, not text |
| `title` | text | Required. Shown to the customer. Up to 200 characters |
| `description` | text | A line under the title. Up to 1,000 |
| `orderRef` | text | Your order number. Up to 100 |
| `customerName` | text | Shown in the dashboard. Cut at 100 |
| `customerEmail` | text | Cut at 200 |
| `customerPhone` | text | Cut at 30 |
| `successUrl` | URL | Return button after payment. Up to 2,000 |
| `cancelUrl` | URL | Cancel button. Up to 2,000 |
| `expiryMinutes` | whole number | 5 to 1440. Uses the dashboard setting when absent |
| `instapayLink` | URL | A different InstaPay link for this payment. Up to 500 |
| `metadata` | object | Anything you want back in webhooks. Up to 4,000 characters |

Response `201`:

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

`payableAmount` is what the customer transfers. It exceeds `amount` by a few piasters that identify the order. Use `amount` in your own accounts.

## Avoid duplicates

If the connection drops after you send the request, you cannot tell whether the payment was created. Send an `Idempotency-Key` that stays the same for each order, such as `order-1050`, and retry freely:

- Same key, same details: you get the same payment in its current state, with status `200` and `Idempotent-Replayed: true`.
- Same key, different details: status `409` with code `idempotency_conflict`.

To let a customer pay again for an order whose payment expired, use a new key such as `order-1050-2`.

## Get a payment

```http
GET /api/v1/sessions/{id}
```

The response matches the one from creation. After payment, `verificationMethod`, `senderIpa`, `transactionRef` and `paidAt` are filled in.

| Status | Meaning |
| --- | --- |
| `PENDING` | Waiting for the customer to transfer |
| `UNDER_REVIEW` | Transfer details arrived and wait for the merchant |
| `PAID` | The money arrived. Final, never changes |
| `REJECTED` | The merchant did not find the transfer. The customer can send details again |
| `EXPIRED` | Time ran out. Can still become `PAID` if the bank message was late |
| `CANCELLED` | Your site cancelled it |

`verificationMethod` tells how it was confirmed: `APP_AUTO`, `SMS_AUTO`, `RECEIPT_OCR`, `TELEGRAM` or `ADMIN_MANUAL`.

## List payments

```http
GET /api/v1/sessions?status=PAID&limit=50
```

Newest first. All of these are optional:

| Query | |
| --- | --- |
| `status` | One of the statuses above |
| `orderRef` | Your order number |
| `limit` | 1 to 100, default 50 |
| `cursor` | The `nextCursor` of the previous page |

```json
{
  "data": [{ "id": "cs_...", "status": "PAID" }],
  "nextCursor": "cs_..."
}
```

`nextCursor` is `null` on the last page.

## Cancel a payment

```http
POST /api/v1/sessions/{id}/cancel
```

Returns the cancelled payment. A paid one cannot be cancelled and answers `409` with code `already_paid`. Cancelling does not return money. If the customer had already transferred, refund them from your bank app.

## Set the webhook address

```http
PUT /api/v1/webhook
Content-Type: application/json

{ "url": "https://shop.example/instapay" }
```

Returns the `webhookSecret` you check signatures with. You can do the same in the dashboard. See [Webhooks](webhooks.md).

## Gateway health

```http
GET /api/health
```

Needs no key. Answers `200` when the gateway works and `503` when its database is unavailable, which suits uptime monitors.

## Errors

Every error has a readable `error` and a stable `code` for your program:

```json
{ "error": "Field 'title' is required", "code": "invalid_request" }
```

| Status | `code` | What to do |
| --- | --- | --- |
| 400 | `invalid_request` | Fix the request. `error` names the field |
| 401 | `unauthorized` | Check the key, and that it is not disabled |
| 404 | `not_found` | This key has no such payment |
| 409 | `idempotency_conflict` | The key was used for a different order |
| 409 | `already_paid` | The payment is already paid |
| 413 | `too_large` | The request is over 64 KB |
| 429 | `rate_limited` | Wait the seconds in `Retry-After`, then retry |
| 500 | `server_error` | Retry later with the same `Idempotency-Key` |

## Limits

- 120 requests a minute for each key.
- 30 attempts a minute with a wrong key from one IP address.
- 1,200 requests a minute from one IP address across the whole gateway.

Do not ask for the status every second. Rely on webhooks, and ask only when one is late.

## Complete examples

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

## OpenAPI file

[openapi.json](https://gateway.example.com/openapi.json) describes everything above. Import it into Postman or Insomnia, or generate a client for your language.
