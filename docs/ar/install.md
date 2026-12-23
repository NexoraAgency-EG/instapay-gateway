# التثبيت عندك

النسخة دي بتشتغل لنشاط واحد، من غير حساب عند نكسورا ومن غير موافقة من حد. مجانية للاستخدام الشخصي وغير التجاري. الاستخدام التجاري محتاج ترخيص من [نكسورا](https://nexora-portal.com/).

## على جهازك

محتاج [Node.js](https://nodejs.org) إصدار 22 أو أحدث، و[Git](https://git-scm.com).

```bash
git clone https://github.com/NexoraAgency-EG/instapay-gateway.git
cd instapay-gateway
npm install
npm run setup
npm run build
npm start
```

`npm run setup` بيعمل ملف `.env` فيه كلمة سر ومفتاح عشوائيين، وبيجهّز قاعدة البيانات. كلمة السر بتظهر في آخر سطر. افتح `http://localhost:3000/dashboard` وادخل باسم `admin`.

كده تقدر تجرّب كل حاجة، ما عدا الموبايل وأزرار Telegram لأنهم محتاجين عنوان `https://`.

## على سيرفر

محتاج سيرفر Linux بذاكرة 2 جيجا على الأقل، وعليه [Docker](https://docs.docker.com/engine/install/)، ودومين بيشاور عليه.

```bash
git clone https://github.com/NexoraAgency-EG/instapay-gateway.git
cd instapay-gateway
cp .env.example .env
openssl rand -hex 32
nano .env
```

في ملف `.env` اكتب:

```ini
APP_URL="https://pay.example.com"
ADMIN_PASSWORD="كلمة سر طويلة من عندك"
SESSION_SECRET="الناتج من أمر openssl"
```

وبعدها شغّلها:

```bash
docker compose up -d --build
```

البوابة بتشتغل على `127.0.0.1:3000` بس، ومحتاجة قدامها برنامج يديها `https://`. أسهل واحد [Caddy](https://caddyserver.com/docs/install)، وملفه `/etc/caddy/Caddyfile` بيكون:

```text
pay.example.com {
    reverse_proxy 127.0.0.1:3000
}
```

شغّل `sudo systemctl reload caddy` وافتح `https://pay.example.com/dashboard`. لو بتستخدم Nginx، لازم يبعت `X-Forwarded-For`، لأن حدود الطلبات بتعتمد عليه.

> الاستضافة المشتركة وVercel وNetlify مش هينفعوا. البوابة بتحفظ قاعدة بيانات في ملف وبتشتغل كل دقيقة في الخلفية، فمحتاجة سيرفر دايم.

## الإعدادات

| المتغير | |
| --- | --- |
| `APP_URL` | العنوان اللي العملاء بيفتحوه |
| `ADMIN_USERNAME` و`ADMIN_PASSWORD` | دخول لوحة التحكم |
| `SESSION_SECRET` | بيوقّع تسجيل الدخول. 32 حرف أو أكتر. لو غيّرته، الكل بيخرج |
| `GATEWAY_MODE` | `single` لنشاط واحد، و`hosted` [لتجار كتير](operate.md) |
| `DATABASE_URL` | مكان قاعدة البيانات. Docker بيحدده لوحده |
| `DEFAULT_MERCHANT_NAME` و`DEFAULT_IPA_ADDRESS` | قيم أول تشغيل بس، وبعدها من لوحة التحكم |
| `ALLOW_PRIVATE_WEBHOOKS` | `true` لو متجرك على نفس الشبكة الداخلية |
| `ANDROID_APP_URL` و`WOOCOMMERCE_PLUGIN_URL` | روابط تحميل بديلة. الأصل هو آخر إصدار على GitHub |

البوابة مش بتسمح بالدخول لو سايب كلمة السر أو المفتاح بالقيم المكتوبة في المثال.

## التحديث

اعمل نسخة احتياطية الأول. مع Docker:

```bash
docker compose exec gateway node scripts/db-backup.mjs
git pull
docker compose up -d --build
```

من غير Docker، اقفل البوابة وبعدها:

```bash
npm run db:backup
git pull
npm install
npm run setup
npm run build
npm start
```

قاعدة البيانات بتتحدّث لوحدها وبياناتك بتفضل.

## النسخ الاحتياطي

البيانات المهمة هي قاعدة البيانات وصور الإيصالات. مع Docker:

```bash
docker compose exec gateway node scripts/db-backup.mjs
docker compose cp gateway:/app/data/backups ./backups
docker compose cp gateway:/app/data/uploads ./uploads
```

انقل النسخ لمكان بره السيرفر. من غير Docker، `npm run db:backup` بيحفظ النسخة في `data/backups`، والإيصالات في `data/uploads`. احتفظ كمان بنسخة من ملف `.env` في مكان آمن.

عشان ترجّع نسخة:

```bash
docker compose stop gateway
docker compose run --rm --no-deps gateway sh -c "rm -f data/gateway.db-wal data/gateway.db-shm && cp data/backups/FILE.db data/gateway.db"
docker compose start gateway
```
