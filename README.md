<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./public/logos/nexora-light.png" />
    <img src="./public/logos/nexora-dark.png" alt="Nexora" height="56" />
  </picture>

  <h1>InstaPay Gateway by Nexora</h1>

  <p>استقبل تحويلات InstaPay على حسابك مباشرة، والأوردر يتأكد لوحده من رسالة البنك.</p>
  <p>Take InstaPay transfers straight into your own account and let the bank message confirm the order.</p>

  <p>
    <a href="https://github.com/NexoraAgency-EG/instapay-gateway/actions/workflows/ci.yml"><img src="https://github.com/NexoraAgency-EG/instapay-gateway/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI" /></a>
  </p>
  <p>
    <a href="https://instapay-gateway.nexora-portal.com"><b>الموقع · Live</b></a> ·
    <a href="docs/ar/start.md"><b>الشرح بالعربي</b></a> ·
    <a href="docs/en/start.md"><b>English docs</b></a> ·
    <a href="docs/en/api.md">API</a> ·
    <a href="https://github.com/NexoraAgency-EG/instapay-gateway/releases/latest">Downloads</a> ·
    <a href="https://nexora-portal.com/">Nexora</a>
  </p>
</div>

![صفحة البداية](docs/images/home.png)

| صفحة الدفع · Payment page | لوحة التحكم · Dashboard |
| --- | --- |
| <img src="docs/images/pay.png" alt="صفحة الدفع" width="260" /> | <img src="docs/images/dashboard.png" alt="لوحة التحكم" width="560" /> |

## الفكرة

كل أوردر بياخد مبلغ مختلف بالقروش، زي `450.17`. لما البنك يبعت رسالة إن المبلغ ده وصل، البوابة تعرف الأوردر وتأكده وتبلّغ موقعك. الفلوس بتروح من العميل لحسابك على طول ومش بتعدي على حد.

- **صفحة دفع** بالعربي والإنجليزي، فيها زرار بيفتح InstaPay ورمز QR.
- **تأكيد تلقائي** من إشعار تطبيق البنك أو رسائله عن طريق تطبيق أندرويد، وحماية من الرسائل المزيفة.
- **موافقة يدوية** من لوحة التحكم أو Telegram لأي عملية مش واضحة.
- **ربط سهل:** رابط دفع، أو زرار بسطر واحد، أو إضافة ووكومرس، أو API بإشعارات موقّعة.

## جرّبها على جهازك

محتاج Node.js 22 أو أحدث.

```bash
git clone https://github.com/NexoraAgency-EG/instapay-gateway.git
cd instapay-gateway
npm install
npm run setup
npm run dev
```

كلمة سر لوحة التحكم بتظهر في آخر سطر من `npm run setup`. للتشغيل على سيرفر بـDocker شوف [التثبيت](docs/ar/install.md). ولو مش عايز تثبّت حاجة، [اطلب حساب](https://instapay-gateway.nexora-portal.com/signup) من نكسورا.

## الشرح

| العربي | English |
| --- | --- |
| [البداية](docs/ar/start.md) | [Getting started](docs/en/start.md) |
| [ربط الموبايل](docs/ar/phone.md) | [Connect a phone](docs/en/phone.md) |
| [التأكيد وحدوده](docs/ar/confirmation.md) | [Confirmation and its limits](docs/en/confirmation.md) |
| [ربط المتجر](docs/ar/stores.md) | [Connect a store](docs/en/stores.md) |
| [مرجع الـAPI](docs/ar/api.md) | [API reference](docs/en/api.md) |
| [الإشعارات](docs/ar/webhooks.md) | [Webhooks](docs/en/webhooks.md) |
| [التثبيت](docs/ar/install.md) | [Installation](docs/en/install.md) |
| [لتجار كتير](docs/ar/operate.md) | [Many merchants](docs/en/operate.md) |
| [الأمان والبيانات](docs/ar/security.md) | [Security and data](docs/en/security.md) |
| [حل المشاكل](docs/ar/troubleshooting.md) | [Troubleshooting](docs/en/troubleshooting.md) |

The gateway serves the same pages at `/docs`, with your own address in the examples. If you change the code, read [Contributing](CONTRIBUTING.md), [how it works](docs/ARCHITECTURE.md) and [AGENTS.md](AGENTS.md).

## How it works

Every order gets its own amount, down to the piaster, such as `450.17`. When the bank reports that amount, the gateway knows the order, confirms it and notifies your site. Money goes from the customer straight to the merchant.

It includes a bilingual payment page, an Android app that reads messages from the bank you choose, protection against faked bank messages, manual approval in the dashboard or on Telegram, a WooCommerce plugin, a one-line payment button, and a REST API with signed webhooks. It runs for one business on its own machine, or for many merchants on one domain.

InstaPay has no official merchant API. This project is independent and is not affiliated with InstaPay, which is a trademark of its owner.

## الترخيص · License

مجاني للاستخدام الشخصي وغير التجاري. الاستخدام التجاري أو تقديمه كخدمة للغير محتاج ترخيص مكتوب من [نكسورا](https://nexora-portal.com/).

[PolyForm Noncommercial 1.0.0](LICENSE). Free for personal and non-commercial use. Commercial use, or offering it to others as a service, needs a written licence from [Nexora](https://nexora-portal.com/).
