<div align="center">
  <img src="./public/logos/instapay-dark.png" alt="InstaPay" height="58" />
  &nbsp;&nbsp;&nbsp;&nbsp;
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./public/logos/nexora-light.png" />
    <img src="./public/logos/nexora-dark.png" alt="Nexora Agency" height="46" />
  </picture>

  <h1>InstaPay Open Gateway — بوابة دفع إنستاباي</h1>

  <p>
    <strong>Developed by <a href="https://nexora-portal.com/">Nexora Agency</a></strong>
  </p>

  <p>
    <a href="#license-non-commercial">License: PolyForm Noncommercial 1.0.0 (Personal Use Only)</a> •
    <a href="#quick-start">Quick Start</a> •
    <a href="#rest-api-integration">REST API</a> •
    <a href="#android-sms-forwarder">SMS Forwarder</a>
  </p>
</div>

---

## ⚠️ Important Licensing Notice (للاستخدام الفردي فقط)

> **This repository is source-available and FREE for personal, educational, and non-commercial use ONLY.**  
> **Commercial use, multi-tenant hosting, or offering this software as a paid SaaS is strictly prohibited** without a separate written commercial license from **[Nexora Agency](https://nexora-portal.com/)**, as Nexora offers the hosted commercial SaaS edition.
>
> **تنبيه الترخيص:** هذا المشروع مفتوح المصدر ومجاني **للاستخدام الفردي والشخصي فقط**. لا يُسمح باستخدامه تجارياً أو إعادة بيعه كـ SaaS بدون ترخيص تجاري من شركة **نكسورا (Nexora)**، حيث نعمل على توفيره كخدمة SaaS رسمية.

---

## Features

- **Bilingual Checkout (`/pay/[id]`)**: Arabic (RTL) & English (LTR) switcher, **InstaPay & Nexora branding**, dynamic QR code, 1-click IPA & exact amount copy, live countdown timer, and automatic status polling.
- **Direct InstaPay App Launch (`ipn.eg/S/...`)**: Configure a global store InstaPay link or pass a custom `instapayLink` per checkout session/payment link so users tap one button to open the InstaPay mobile app directly.
- **Multi-Channel Payment Verification**:
  1. **Bank SMS / Notification Auto-Match (`/api/webhooks/sms`)**: Parses Arabic & English bank/IPN alerts (including Arabic-Indic numerals `٠١٢٣`) and confirms matching orders automatically.
  2. **Unique Micro-Piasters Anti-Collision**: Optionally appends `.01–.99 EGP` so simultaneous orders of the same base amount never collide.
  3. **Receipt Upload + Pluggable OCR**: Upload transfer screenshots and/or transaction references; optional **OpenAI Vision** or **Gemini Vision** parses receipts automatically.
  4. **Telegram Bot 1-Click Approval (`/api/webhooks/telegram`)**: Receive instant alerts with inline **Approve / Reject** buttons.
  5. **Merchant Console (`/dashboard`)**: Full transaction review, receipt viewer, built-in Bank SMS simulator, API keys, webhook logs & retry, and live settings.
- **Stripe-Style REST API & HMAC-SHA256 Webhooks (`/api/v1/sessions`)**.

---

## Quick Start

```bash
npm install
cp .env.example .env
npx prisma generate
npx prisma db push
npm run db:seed
npm run dev
```

- Landing Page: `http://localhost:3000`
- Demo Checkout: `http://localhost:3000/pay/cs_demo_pending_01`
- Merchant Dashboard: `http://localhost:3000/dashboard` (log in with `ADMIN_USERNAME` / `ADMIN_PASSWORD` from `.env`)

---

## REST API Integration

### Create a Payment Session

```bash
curl -X POST http://localhost:3000/api/v1/sessions \
  -H "Authorization: Bearer YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "amount": 350,
    "title": "Order #1050",
    "orderRef": "ORD-1050",
    "instapayLink": "https://ipn.eg/S/yourname/instapay/...",
    "customerName": "Ahmed Ali",
    "successUrl": "https://yourstore.com/orders/1050/success"
  }'
```

### Verify Outbound Webhooks (`X-InstaPay-Signature`)

```ts
import crypto from "node:crypto";

export function verifyInstaPayWebhook(rawBody: string, header: string, secret: string) {
  const parts = Object.fromEntries(header.split(",").map((p) => p.split("=")));
  const expected = crypto
    .createHmac("sha256", secret)
    .update(`${parts.t}.${rawBody}`)
    .digest("hex");
  return crypto.timingSafeEqual(Buffer.from(parts.v1), Buffer.from(expected));
}
```

---

## Android SMS Forwarder

Point **SMS Forwarder**, **MacroDroid**, or **Tasker** on your bank-SMS phone to:

- **URL**: `https://your-gateway-domain.com/api/webhooks/sms`
- **Header**: `x-webhook-secret: YOUR_SMS_WEBHOOK_SECRET`
- **JSON Body**:
```json
{
  "sender": "{sms_sender}",
  "message": "{sms_body}"
}
```

The secret is generated per install; copy it from **Dashboard → Gateway Settings**.

---

## Before Going Live

- Set a private `ADMIN_PASSWORD` and a random `SESSION_SECRET` of 32+ characters (`openssl rand -hex 32`). In production, login stays locked until both are set.
- For Telegram approval buttons, set `APP_URL` to your public `https://` address, then save **Gateway Settings** once to register the webhook.
- Try real messages from your bank in the dashboard's SMS simulator. Wording that is not recognised is ignored, never confirmed.

---

## License & Commercial SaaS

Licensed under **PolyForm Noncommercial License 1.0.0** — see [LICENSE](./LICENSE).  
For commercial / SaaS licensing, visit **[nexora-portal.com](https://nexora-portal.com/)**.
