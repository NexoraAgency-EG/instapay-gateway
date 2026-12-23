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
    <a href="#automatic-confirmation">Android App</a> •
    <a href="#woocommerce">WooCommerce</a>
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
- **Android App (`apps/android`)**: Reads the bank app notifications and bank SMS you choose and confirms orders without you. Connects by QR, keeps messages while offline, and Telegram warns you if the phone goes silent.
- **WooCommerce Plugin & One-Line Pay Button**: Connect a store with an address and an API key, or paste one `<script>` line in any website.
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

Failed webhooks are sent again after 1, 5, 30, 120 and 360 minutes with the same event `id`. Answer with a 2xx status; redirects count as failures.

---

## Automatic Confirmation

### 1. Connect the phone

1. Host the gateway on an `https://` address and set `APP_URL` to it.
2. Build the app with JDK 17 and the Android SDK, then install `app/build/outputs/apk/debug/app-debug.apk` on the phone that receives your bank messages:
   ```bash
   cd apps/android && ./gradlew assembleDebug
   ```
   For a signed release build, create `apps/android/keystore.properties` (`storeFile`, `storePassword`, `keyAlias`, `keyPassword`) and run `./gradlew assembleRelease`. Keep the keystore private and backed up.
3. **Dashboard → Phone & Buttons → Connect a Phone**, then scan the QR with the phone's camera.
4. In the app, allow its permissions and choose your bank app, bank SMS name, or both.

### 2. What is confirmed without you

| Message | Confirmed automatically |
| --- | --- |
| Notification from the bank app you chose | Any amount |
| SMS from your bank whose balance continues the last known one | Any amount |
| Any other SMS from your bank | Up to **Auto-Approve Up To** |
| Anything else | Never |

An SMS sender name can be faked, but the app that posts a notification cannot. For the balance check, enter your current balance once under **Phone & Buttons**. If a bank message is missed the check stops matching, and the limit applies until you enter the balance again.

A wrong amount, or a transfer sent after the order expired, always needs you.

The app sends only messages that mention money, from the banks you choose. One-time passwords stay on the phone.

## WooCommerce

1. Zip `apps/woocommerce/nexora-instapay-gateway` and upload it under **Plugins → Add New → Upload**.
2. Create an API key for the store in the gateway dashboard.
3. **WooCommerce → Settings → Payments → InstaPay**: enter the gateway address and the key, then save. The store currency must be EGP.

## Pay Button

Create a button under **Dashboard → Phone & Buttons** and paste its code in any website, or share its `/buy/...` link. The price is stored on the gateway, so a visitor cannot change it.

```html
<script src="https://your-gateway-domain.com/button.js" data-button="btn_..." async></script>
```

---

## Other SMS Forwarders

Use this only if you do not use the Android app above.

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
- Add your bank's SMS sender name to **Allowed Bank SMS Senders**. While the list is empty, every SMS match waits for your approval.
- Set **Auto-Approve Up To** to the largest payment you would risk on a fake SMS (default 1,000 EGP). Larger payments wait for your approval.
- Try real messages from your bank in the dashboard's SMS simulator. Wording that is not recognised is ignored, never confirmed.

---

## License & Commercial SaaS

Licensed under **PolyForm Noncommercial License 1.0.0** — see [LICENSE](./LICENSE).  
For commercial / SaaS licensing, visit **[nexora-portal.com](https://nexora-portal.com/)**.
