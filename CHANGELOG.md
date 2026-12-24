# Changelog & Agent Work Log

Every change made to this repository is documented here in detail so multiple agents can collaborate safely without stepping on each other's work.

---

## [2026-12-24] — Hosted Site Taken Down, Cron Advice Corrected (branch `docs/no-live-site`)
**Summary**: Nexora's hosted site is being removed from the shared plan until a server of its own is ready. Documentation only.

- `README.md`: removed the links to the live site and its sign-up page.
- `docs/{ar,en}/install.md`: the cron job for managed hosting runs every 4 minutes and restarts the app when it does not answer. Hostinger stops an app after 5 minutes without a visit. With a 15-minute interval the app kept starting again, and one start hung for about 11 minutes, probably at the plan's process limit; touching `tmp/restart.txt` fixed it. The full cron command has not been run as a cron job.
- The site at `instapay-gateway.nexora-portal.com` mentioned in older entries is no longer maintained.

### Verification
- `npm test`: 99/99 passing. `npx tsc --noEmit`: 0 errors. `npm run build`: passed.

---

## [2026-12-24] — Page Polish, Simultaneous Orders and Repository Files (branch `feat/polish-and-repo`)
**Summary**: New merchants are guided through setup, several page problems on phones are fixed, orders that arrive together no longer fail, and the repository has its contribution files.

### Behaviour Changes
- **Fixed**: when many requests arrived at the same moment, database writes could block each other for seconds and some orders were answered with an error. Each process now uses one SQLite connection and waits up to 20 seconds (`src/lib/db.ts`). A `DATABASE_URL` that already has `?` options is left as it is.
- The payments tab shows setup steps until the first payment is confirmed. **Payment link** opens Settings while no InstaPay address is set.
- A new payment link can be sent on WhatsApp. The operator console shows totals and copies the sign-up link.
- Payment page: says what to do in the InstaPay app, shows order details after payment, and has the seller's name in the browser title and link preview. The name is not shown for a suspended merchant.
- Passwords and secrets can be shown while typing.
- **Fixed** on phones: the language button touched the logo, the InstaPay address broke in the middle of a word, the open section was out of view, and messages covered the save button.
- Added a share image, `/robots.txt` and `/sitemap.xml`. Payment pages and dashboards ask not to be indexed.

### Repository
- Added contributing guide, code of conduct, issue forms (one for unread bank messages) and a pull request template. README has the live address and new screenshots.

### Files
- Added: `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `.github/{ISSUE_TEMPLATE/*,pull_request_template.md}`, `docs/images/{pay,dashboard}.png`, `src/app/{robots,sitemap}.ts`, `src/app/opengraph-image.png`, `src/app/pay/[id]/layout.tsx`, `src/app/dashboard/SetupSteps.tsx`, `src/lib/site.ts`
- Modified: `src/lib/{db,merchants,client}.ts`, `src/lib/__tests__/merchants.test.ts`, `src/components/{ui,BrandLogos}.tsx`, `src/app/layout.tsx`, `src/app/{pay,buy}/[id]/page.tsx`, `src/app/dashboard/{page,Dashboard,PaymentsTab}.tsx`, `src/app/platform/{page,PlatformConsole}.tsx`, `README.md`, `SECURITY.md`, `AGENTS.md`, `docs/ARCHITECTURE.md`, `docs/{ar,en}/start.md`
- No schema, API or required environment changes.

### Verification
- `npm test`: 99/99 passing. `npx tsc --noEmit`: 0 errors. `npm run build`: passed.
- Load check, 20 simultaneous requests: 18 errors and 11 seconds at worst before; none and 43 ms after.
- Pages opened in a browser with made-up data: dashboard, operator console, payment page in every state, button page, docs, at 375 and 1280 px.

---

## [2026-12-24] — Managed Node.js Hosting (branch `feat/managed-node-hosting`)
**Summary**: The gateway can run on shared hosting that supports Node.js, such as Hostinger's web and cloud plans.

### Behaviour Changes
- `npm run build:hosting` builds, backs up and upgrades the database. It refuses to run while the data is inside the project folder, which every deployment replaces.
- The Prisma engine starts at most 4 threads (`TOKIO_WORKER_THREADS`), and `next.config` is no longer TypeScript. Both used one thread per processor, which reached the process limit of a shared host with 64 processors.
- `npm run db:backup -- --keep=30` deletes older backups. With `DATA_DIR` set, the gateway also makes one a day by itself and keeps 30.
- **Fixed**: two processes on one database could give two orders the same amount. Amounts are now chosen inside a write transaction. Hostinger runs one process per host name.

### Env
- New, optional: `DATA_DIR` (receipts and backups, default `data/`), `NEXT_BUILD_CPUS`. No schema or API changes.

### Files
- Added: `scripts/build-hosting.mjs`, `src/lib/backup.ts`, `src/lib/__tests__/hosting.test.ts`
- Renamed: `next.config.ts` to `next.config.mjs`
- Modified: `scripts/{db-backup,db-deploy}.mjs`, `src/lib/{db,receipts,jobs,sessions}.ts`, `src/lib/__tests__/merchants.test.ts`, `src/app/api/admin/receipts/[filename]/route.ts`, `package.json`, `.env.example`, `docs/{ar,en}/install.md`, `docs/ARCHITECTURE.md`, `AGENTS.md`

### Verification
- `npm test`: 96/96 passing. `npx tsc --noEmit`: 0 errors. `npm run build:hosting`: passed from a clean copy.
- Ran on a Hostinger shared plan from a temporary folder, since removed: migration, login, pages, 60 requests, backup and restart. 16 threads and about 180 MB.
- Deployed at `instapay-gateway.nexora-portal.com` through Hostinger's build, then updated over SSH: pages, health and the daily backup checked. 13 threads.
- The two-process test failed on the old code (59 different amounts for 60 orders) and passes now.

---

## [2026-12-23] — Arabic Telegram Bot and Test Message (branch `feat/arabic-telegram-bot`)
**Summary**: The bot writes in Arabic, and the dashboard can send a test message.

### Behaviour Changes
- All bot messages, buttons and answers are in Arabic, for merchants and for the operator.
- **Settings > Send a test message** tries the typed token and chat ID before saving and explains a failure.
- **Fixed**: after an approval by someone whose Telegram name contains `_`, the message was not updated and its buttons stayed. Messages now use HTML instead of Markdown.
- Pressing a button on a payment that is already closed updates the message with its real state.
- Phone problems are shown in Arabic in the dashboard.
- `.gitattributes` keeps LF line endings. On Windows, two documentation tests failed after a fresh checkout.

### API
- New: `POST /api/admin/telegram/test`. No schema or env changes.

### Files
- Added: `src/lib/messages.ts` (translations moved from `client.ts`), `src/app/api/admin/telegram/test/route.ts`, `.gitattributes`
- Modified: `src/lib/{telegram,devices,client}.ts`, `src/app/api/webhooks/telegram/[merchantId]/route.ts`, `src/app/api/admin/settings/route.ts`, `src/app/api/signup/route.ts`, `src/app/api/checkout/[id]/route.ts`, `src/app/dashboard/{SettingsTab,ConnectTab}.tsx`, `docs/{ar,en}/confirmation.md`, `docs/ARCHITECTURE.md`, three test files

### Verification
- `npm test`: 92/92 passing. `npx tsc --noEmit`: 0 errors. `npm run build`: passed.
- Not tried with a real bot yet.

---

## [2026-12-23] — Version 2.0.0: Protection, New Design, Documentation (branch `feat/multi-tenant-saas`)
**Summary**: Limits and duplicate protection on every request, all pages redesigned in Nexora's style in Arabic and English, and full documentation at `/docs`.

### Behaviour Changes
- **Duplicates**: buttons lock from the first press. `POST /api/v1/sessions` accepts `Idempotency-Key`. Simultaneous orders never get the same amount, and prices with piasters now get a unique amount too.
- **Limits**: 1,200 requests a minute per address, 120 per API key, and tighter ones on login, signup, pairing, receipts and buttons. Refusals are `429` with `Retry-After`.
- **Headers**: content security policy with a nonce, no framing, HSTS on `https`. Dashboard changes sent from other sites are refused.
- **Receipts** are checked by content. A replaced receipt is deleted.
- **Checkout**: after a customer sends transfer details, the page no longer asks them to transfer.
- **New event** `payment.expired`, sent once. The dashboard can send `webhook.test`. Resending keeps the same delivery and event id.
- Every page is bilingual. The language is kept in the `nx_lang` cookie.
- The "Verification Mode" setting did nothing and is gone from the dashboard. Its column stays.

### API
- Every error is `{ error, code }`. All payment endpoints answer with the same fields; `verificationMethod`, `metadata` and `createdAt` are included.
- `GET /api/v1/sessions` accepts `status`, `orderRef`, `limit` and `cursor`, and returns `nextCursor`.
- New: `POST /api/admin/api-keys/[id]/test`, `GET /openapi.json`.

### Migration Notes
1. Back up, stop Node servers, then run `npm install` and `npm run setup`. It keeps an existing `.env` and adds two columns to `PaymentSession`.
2. Node.js 22 or newer is required.
3. The app and plugin download buttons use the latest GitHub release unless `ANDROID_APP_URL` or `WOOCOMMERCE_PLUGIN_URL` is set.

### Files
- Added: `docs/**`, `src/app/docs/**`, `src/app/openapi.json/route.ts`, `src/app/{error,not-found}.tsx`, `src/app/icon.png`, `src/app/buy/[id]/BuyForm.tsx`, `src/app/signup/SignupForm.tsx`, `src/app/dashboard/{LoginForm,PaymentsTab,MessagesTab,DevelopersTab,SettingsTab}.tsx`, `src/app/dashboard/types.ts`, `src/components/{ui,Shell,LangProvider}.tsx`, `src/middleware.ts`, `src/lib/{http,lock,session-input,api-session,receipts,lang,lang-server,client,docs,openapi}.ts`, `src/lib/__tests__/docs.test.ts`, `src/app/api/admin/api-keys/[id]/test/route.ts`, `prisma/migrations/20261225000000_idempotency`, `scripts/setup.mjs`, `.github/workflows/ci.yml`, `SECURITY.md`
- Removed: `tailwind.config.ts` (Tailwind 4 reads `globals.css`)
- Modified: all pages and API routes, most of `src/lib`, `public/button.js`, `next.config.ts`, `package.json`, `README.md`, `AGENTS.md`, `.env.example`, `.gitignore`. Comments were trimmed across the gateway, the Android app and the WooCommerce plugin; the reasons moved to `docs/ARCHITECTURE.md`.

### Known Gaps
- Docker is built and started by CI only, not on the development machine.
- No real bank message or bank notification has been tested yet.
- Limits and locks are in memory, so run one copy of the gateway per database.

### Verification
- `npm test`: 90/90 passing. `npx tsc --noEmit`: 0 errors. `npm run build`: passed. `npm audit`: 0 vulnerabilities. The migrations match the schema.
- Fresh copy: `npm ci` and `npm run setup` worked from nothing.
- Production build tried in a browser on desktop and phone sizes in both languages. Repeated presses on checkout, approval and link creation each sent one request.
- Android unit tests and release build passed; PHP syntax is clean.

---

## [2026-12-23] — Many Merchants, Nexora Approval, Self-Host or Hosted (branch `feat/multi-tenant-saas`)
**Summary**: One installation can now serve many separate merchants, each approved by the operator. The same code still runs alone for one business.

### Behaviour Changes
- **`GATEWAY_MODE`**: `single` (default) is one business with no approval. `hosted` serves many merchants; the `ADMIN_USERNAME` login becomes the operator at `/platform`.
- **Merchants**: settings, API keys, payments, bank messages, phones, balances, buttons, Telegram bot and SMS secret belong to one merchant. Two merchants may wait for the same amount without mixing.
- **Accounts**: `/signup` creates a waiting account; the operator approves or declines it, adds merchants directly (with or without a login), suspends, resets passwords and opens a merchant's dashboard. Suspension acts at once.
- **Login**: limited per visitor; cookies are `secure` on `https`; changing a password signs out other devices. **Everyone must sign in again after this update.**
- **Webhooks**: in production only public `https://` addresses are used. **A single install whose store is on `http://` or a private network must set `ALLOW_PRIVATE_WEBHOOKS=true`.**
- `successUrl` / `cancelUrl` must be web addresses. Payments cannot be created before an InstaPay address is set.
- Changing the InstaPay address sends a Telegram warning. Dashboard totals now count all payments, not the latest 50.
- Failed dashboard actions now show the reason.

### API
- New: `POST /api/signup`, `GET|POST /api/platform/merchants`, `PATCH|DELETE /api/platform/merchants/[id]`, `POST /api/platform/open`, `POST /api/admin/password`, `POST /api/webhooks/{sms,telegram}/[merchantId]`.
- `/api/webhooks/sms` and `/api/webhooks/telegram` still work for the first merchant. The Android app and the WooCommerce plugin need no change.
- API keys: 120 requests a minute.

### Migration Notes
1. Back up the database and stop running Node servers, then run `npm install`, `npx prisma generate` and `npm run db:deploy`. Existing records move to a merchant with the id `default`.
2. The project now uses `prisma/migrations`. A database made with `prisma db push` at commit `8476ab3` is recognised and upgraded; an older one must first be pushed at that commit.
3. New env: `GATEWAY_MODE`, `DOMAIN`, `OPERATOR_TELEGRAM_BOT_TOKEN`, `OPERATOR_TELEGRAM_CHAT_ID`, `ANDROID_APP_URL`, `WOOCOMMERCE_PLUGIN_URL`, `ALLOW_PRIVATE_WEBHOOKS`.

### Files
- Added: `src/lib/{merchants,mode,api-auth,outbound}.ts`, `src/lib/__tests__/merchants.test.ts`, `src/app/{signup,platform}/**`, `src/app/dashboard/{Dashboard,PasswordCard}.tsx`, `src/app/api/{signup,platform}/**`, `src/app/api/admin/password/route.ts`, `src/app/api/webhooks/{sms,telegram}/[merchantId]/route.ts`, `prisma/migrations/**`, `scripts/{db-deploy,db-backup}.mjs`, `docker-compose.hosted.yml`, `deploy/Caddyfile`, `.dockerignore`
- Modified: `prisma/{schema.prisma,seed.ts}`, `src/lib/{auth,sessions,incoming-payments,balance,devices,webhooks,telegram,rate-limit}.ts`, all admin, checkout, button, device, v1 and webhook routes, `src/app/{layout,page}.tsx`, `src/app/dashboard/{page,ConnectTab}.tsx`, both existing test files, `Dockerfile`, `docker-compose.yml`, `package.json`, `package-lock.json`, `.env.example`, `.gitignore`, `README.md`, `AGENTS.md`

### Known Gaps
- Docker is not installed on the development machine, so the Dockerfile and both compose files have not been built or run. The standalone server they start was run directly.
- No email is sent: the operator tells merchants about approval and new passwords.
- One login per merchant. No plans or billing.
- One server with SQLite. The rate limit is in memory.

### Verification
- `npm test`: 76/76 passing, 16 of them new for merchants. `npx tsc --noEmit`: 0 errors. `npm run build`: passed.
- Upgraded a copy of a real local database: row counts unchanged, no broken links between records.
- Production build in hosted mode: signup, refusal before approval, approval, adding a merchant, opening its dashboard, and an API order checked over HTTP and in a browser.

---

## [2026-12-23] — Hands-Free Confirmation, Android App, WooCommerce, Pay Button (branch `feat/sms-spoofing-protection`)
**Summary**: A paired Android phone confirms orders from bank app notifications and SMS. Stores connect with a WooCommerce plugin or a one-line button.

### Behaviour Changes
- **Trust rules** (`processIncomingPayment()`): a notification from a chosen bank app, or an SMS that continues the last proven balance, confirms any amount. Other bank SMS keep `maxAutoApprovePiasters`.
- **Balance check**: the merchant enters the first balance; it then moves only on a match and is never learned from an approved payment.
- **Duplicates**: the SMS and the notification of one transfer count once. A repeated reference never pays a second order.
- **Late messages**: an `EXPIRED` order is confirmed if the bank message arrived within 10 minutes of expiry, even when the phone uploads it later. Uploads over 24 hours late go to review.
- **Unique amounts** are not reused for 24 hours unless all 99 are taken.
- **Webhooks** retry after 1, 5, 30, 120 and 360 minutes. Redirects are no longer followed; before, a redirected POST could be logged as delivered.
- **Jobs** run every minute inside the server (`src/instrumentation.ts`): expiry, webhook retries, offline phones. They need a long-running Node server, not serverless hosting.

### API
- New: `POST /api/device/{pair,heartbeat,messages}`, `GET|POST /api/buttons/[id]`, `PUT /api/v1/webhook`, `POST /api/admin/devices/pairing`, `DELETE /api/admin/devices/[id]`, `POST /api/admin/balances`, `POST|PATCH /api/admin/buttons`.
- New `verificationMethod`: `APP_AUTO`. New pages: `/pair`, `/buy/[id]`.

### Migration Notes
1. **Schema change**: stop running Node servers, then run `npx prisma generate` and `npx prisma db push`. It adds four tables and new columns; existing rows are kept.
2. `APP_URL` must be the public `https://` address. The app refuses plain `http`.

### Files
- Added: `apps/android/**`, `apps/woocommerce/nexora-instapay-gateway/**`, `public/button.js`, `src/instrumentation.ts`, `src/lib/{incoming-payments,balance,devices,jobs,hash,rate-limit}.ts`, `src/lib/__tests__/automation.test.ts`, `src/app/{pair,buy/[id]}/page.tsx`, `src/app/dashboard/ConnectTab.tsx`, and the routes above.
- Modified: `prisma/schema.prisma`, `src/lib/{sms-parser,sessions,webhooks,telegram,auth,auto-approve}.ts`, `src/app/api/webhooks/sms/route.ts`, `src/app/api/admin/overview/route.ts`, `src/app/dashboard/page.tsx`, `src/lib/__tests__/payment-security.test.ts`, `.gitignore`, `README.md`, `AGENTS.md`

### Known Gaps
- No real bank message or bank app notification has been tested. Unknown wording is ignored, never confirmed.
- The app ran on an Android 16 emulator only. Some phone makers stop background apps; test on the real phone.
- Google Play restricts SMS access, so the app is installed directly.
- The rate limit is in memory, per server. The Dockerfile is still unchanged and untested.

### Verification
- `npm test`: 60/60 passing. `npx tsc --noEmit`: 0 errors. `npm run build`: passed. All run in a separate copy.
- Android: 6/6 unit tests, lint 0 errors, debug build passed.
- Emulator: paired by link; SMS (200 EGP) and notification (5,000 EGP) confirmed orders; an OTP and an unlisted sender were not sent; an SMS received offline was delivered 16 seconds after reconnecting.
- WooCommerce 11.4.1 in WordPress Playground: checkout through the Store API, confirmation from the emulator, forged signature refused, review, rejection, wrong amount and two payment pages for one order.

---

## [2026-12-22] — Fake Bank SMS Protection (branch `feat/sms-spoofing-protection`)
**Summary**: An SMS confirms an order automatically only when it comes from a listed bank sender and is within an amount limit. Everything else waits for a person.

### Behaviour Changes
- **Allowed senders** (`allowedSmsSenders`): whole-name match, ignoring case and extra spaces. A message from any other sender is logged as `UNMATCHED` and never touches an order (API status `UNTRUSTED_SENDER`).
- **Empty list (the default)**: every SMS match goes to `UNDER_REVIEW`. **Existing installs stop auto-approving until a bank name is added.**
- **Auto-approve limit** (`maxAutoApprovePiasters`, default `100000` = 1,000 EGP, `null` = no limit): larger payments go to `UNDER_REVIEW`. Also applies to OCR auto-approval.
- SMS matches held for review now send the `payment.under_review` webhook and a Telegram message with the reason.
- `/api/webhooks/sms` responses include `reviewReason`.
- Dashboard: two new settings; the review reason and SMS log notes are now visible.

### Migration Notes
1. **Schema change**: stop running Node servers, then run `npx prisma generate` and `npx prisma db push`. It adds two columns to `GatewaySettings`; existing rows are kept.
2. Dashboard > Gateway Settings: add the bank's sender name exactly as it appears on the phone.

### Files
- Added: `src/lib/auto-approve.ts`
- Modified: `prisma/schema.prisma`, `src/app/api/webhooks/sms/route.ts`, `src/app/api/checkout/[id]/route.ts`, `src/app/api/admin/settings/route.ts`, `src/lib/telegram.ts`, `src/app/dashboard/page.tsx`, `src/lib/__tests__/payment-security.test.ts`, `README.md`, `AGENTS.md`

### Known Gaps
- Sender names can be spoofed. A fake SMS using the bank's exact name and an order's exact amount still passes up to the limit, and the limit is per payment, with no daily total.

### Verification
- `npm test`: 36/36 passing. `npx tsc --noEmit`: 0 errors. `npm run build`: passed. All run in a separate copy with a regenerated Prisma client.
- `prisma db push` on a copy of a populated `dev.db`: all rows kept.
- Dashboard checked in a browser: unknown sender left the order `PENDING`, 320 EGP was `PAID`, 2,500 EGP was held `UNDER_REVIEW` with its reason.

---

## [2026-12-22] — Payment Confirmation Security Fixes (branch `fix/payment-confirmation-security`)
**Summary**: Closed three ways to get an order marked `PAID` without a payment (published SMS secret, forged Telegram callback, outgoing/failed bank SMS read as a credit), plus published admin defaults and paid orders being reversible.

### Behaviour Changes
- **SMS parser fails closed**: a message counts only if it states an incoming, completed transfer. Outgoing, failed, pending and refund messages are `IGNORED`. Balances and fees are never taken as the amount; two possible amounts means no match. A payer's mobile number is no longer used as the reference.
- **SMS secret**: random per install. An install still holding the published `dev-sms-webhook-secret` gets a new one on first use.
- **Telegram webhook**: requires `X-Telegram-Bot-Api-Secret-Token` and an exact chat ID match. Saving settings now calls `setWebhook` with that token.
- **Admin login**: with `NODE_ENV=production`, login returns `503` until `ADMIN_PASSWORD` and `SESSION_SECRET` (32+ characters) are set to private values.
- **Status changes are atomic**: a `PAID` session cannot be rejected, cancelled or moved back to review; admin reject returns `409`. SMS/OCR confirm only `PENDING`/`UNDER_REVIEW`; a person may still confirm an expired or rejected one.
- **OCR auto-approve** (off by default): needs the exact amount (was within 1 EGP) and a reference no paid order used.
- **Seed**: generates a random API key instead of the published demo key.

### Migration Notes
1. Copy the new SMS secret from Dashboard > Gateway Settings into the phone's SMS forwarder; until then its messages get `401`.
2. If Telegram is used, set `APP_URL` to the public `https://` address and save Gateway Settings once.
3. Set private `ADMIN_PASSWORD` and `SESSION_SECRET` before `npm run start` or Docker.
4. Disable the old demo API key (`ipg_live_demo_...`) in the dashboard on any seeded install.
5. No schema migration needed: only the Prisma default of `smsWebhookSecret` changed, and the app always sets it.

### Files
- Added: `src/lib/secrets.ts`, `src/lib/__tests__/payment-security.test.ts`
- Modified: `src/lib/{sms-parser,sessions,telegram,auth,ocr}.ts`, `src/app/api/webhooks/{sms,telegram}/route.ts`, `src/app/api/checkout/[id]/route.ts`, `src/app/api/v1/sessions/[id]/cancel/route.ts`, `src/app/api/admin/{login,settings}/route.ts`, `src/app/api/admin/sessions/[id]/action/route.ts`, `src/app/dashboard/page.tsx`, `prisma/{schema.prisma,seed.ts}`, `docker-compose.yml`, `README.md`, `AGENTS.md`

### Known Gaps
- SMS wording in tests is not from real bank messages; confirm against real ones before going live.
- A spoofed SMS sent to the merchant's phone is not detected. There is no sender allow-list or auto-approve limit yet.
- Outbound webhooks are still sent once, with manual resend. The Dockerfile is unchanged and untested.

### Verification
- `npm test`: 32/32 passing (24 new, routes run against a temporary SQLite database).
- `npx tsc --noEmit`: 0 errors.
- `npm run build`: passed in a separate copy; production-mode login and SMS secret checks confirmed over HTTP.

---

## [2026-12-22] — Initial Collaboration Handoff Docs (`AGENTS.md`, `CHANGELOG.md`)
**Summary**: Added multi-agent coordination rules and a full baseline log of all commits and files in the repository.

### Files Added
- `AGENTS.md`: Mandatory handoff protocol, project invariants (licensing, integer piasters, offline build, Windows Prisma lock note, URL normalization, gitignore rules), and full architecture map.
- `CHANGELOG.md`: Detailed history of all changes from repository creation onward.

---

## [2026-12-22] — Commit `88119ca`: Official InstaPay & Nexora Logos
**Summary**: Replaced temporary SVG placeholder logos with official Nexora and InstaPay PNG brand assets across the web UI and GitHub README.

### Files Added
- `public/logos/instapay-dark.png` (124,740 bytes) — Purple banner InstaPay logo (Arabic + English) for dark surfaces.
- `public/logos/instapay-light.png` (28,819 bytes) — Square `i>>P INSTAPAY` logo for light surfaces.
- `public/logos/nexora-dark.png` (3,976 bytes) — Dark Nexora ribbon mark for light backgrounds.
- `public/logos/nexora-light.png` (3,181 bytes) — White Nexora ribbon mark for dark backgrounds.

### Files Removed
- `public/instapay-logo.svg`
- `public/nexora-logo.svg`

### Files Modified
- `src/components/BrandLogos.tsx`: Rewrote `InstaPayLogo` and `NexoraLogo` to render the official PNGs in `/public/logos/` with light/dark surface wrappers.
- `src/app/page.tsx`: Updated landing header to use `<InstaPayLogo variant="dark" />` and `<NexoraLogo variant="dark" />`.
- `src/app/pay/[id]/page.tsx`: Updated checkout header, mobile summary badge, and Nexora footer to use the new `BrandLogos` components.
- `src/app/dashboard/page.tsx`: Updated dashboard header to display `<InstaPayLogo variant="light" />` and `<NexoraLogo variant="light" />`.
- `README.md`: Embedded `./public/logos/instapay-dark.png` and `<picture>` light/dark adaptive `nexora-dark.png` / `nexora-light.png`.

### Verification (`88119ca`)
- `npx tsc --noEmit`: Passed (0 errors).
- `npm test`: Passed (8/8 tests across 4 suites).
- `npm run build`: Passed (15 routes built cleanly).
- Pushed to `origin/main` on `https://github.com/NexoraAgency-EG/instapay-gateway`.

---

## [2026-12-22] — Commit `fd27036`: Initial Release — InstaPay Open Gateway by Nexora
**Summary**: Built the complete self-hosted InstaPay payment gateway, including Prisma SQLite schema, REST API, HMAC-SHA256 webhooks, multi-channel verification (Bank SMS auto-match, Receipt upload + optional OCR, Telegram 1-click approval, Admin manual review), bilingual RTL/LTR checkout UI with direct `ipn.eg` app launch, Merchant Dashboard with SMS simulator, Docker configuration, and PolyForm Noncommercial 1.0.0 licensing.

### Database & Environment
- `prisma/schema.prisma`:
  - `GatewaySettings`: Singleton (`id = "default"`) storing `merchantName`, `ipaAddress`, `instapayLink`, `brandColor`, `verificationMode` (`HYBRID` | `SMS_WEBHOOK` | `RECEIPT_APPROVAL` | `TELEGRAM_ONLY`), `autoApproveOnSmsMatch`, `autoApproveOnOcrMatch`, `enableUniqueCents`, `sessionExpiryMinutes`, `smsWebhookSecret`, `telegramBotToken`, `telegramChatId`, `ocrProvider`, `ocrApiKey`.
  - `ApiKey`: Stores hashed Bearer API keys (`sha256`), `keyPrefix`, `webhookUrl`, `webhookSecret`, `isActive`, `lastUsedAt`.
  - `PaymentSession`: Stores `id` (`cs_...` or `pl_...`), `orderRef`, `title`, `description`, optional per-session `instapayLink`, integer `amountPiasters`, `uniqueSuffixPiasters`, `payablePiasters`, `status` (`PENDING` | `UNDER_REVIEW` | `PAID` | `EXPIRED` | `REJECTED` | `CANCELLED`), `verificationMethod`, customer fields, `successUrl`/`cancelUrl`, `senderIpa`, `transactionRef`, `receiptImageName`, `ocrExtractedJson`, `expiresAt`, `paidAt`.
  - `IncomingSmsLog`: Logs every message sent to `/api/webhooks/sms` with parsed amount/reference/IPA and match status (`MATCHED` | `UNMATCHED` | `DUPLICATE` | `IGNORED`).
  - `WebhookDelivery`: Logs outbound HMAC-signed webhook attempts, HTTP status, and response body.
- `prisma/seed.ts`: Seeds default `GatewaySettings`, demo API key (`ipg_live_demo_9f8a7b6c5d4e3f2a1b0c9d8e`), and 3 sample sessions (`cs_demo_pending_01`, `cs_demo_review_02`, `cs_demo_paid_03`).
- `.env.example`: Template env vars (`DATABASE_URL`, `APP_URL`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `SESSION_SECRET`, `DEFAULT_MERCHANT_NAME`, `DEFAULT_IPA_ADDRESS`).

### Core Libraries (`src/lib/`)
- `src/lib/db.ts`: Singleton `PrismaClient` instance.
- `src/lib/money.ts`: `egpToPiasters`, `piastersToEgp`, `formatEgp`, `pickUniqueSuffix` (1..99 unused suffix selector).
- `src/lib/sms-parser.ts`: `parseIncomingPaymentMessage` — normalizes Arabic-Indic (`٠-٩`) & Eastern Arabic-Indic (`۰-۹`) numerals, detects credit vs. debit keywords, extracts EGP amount, transaction reference/RRN, and sender IPA.
- `src/lib/sessions.ts`: `getOrCreateSettings`, `normalizeInstapayLink`, `createPaymentSession`, `expireStaleSessions`, `markSessionPaid`, `markSessionRejected`.
- `src/lib/qr.ts`: `generateInstaPayQrDataUrl` — generates PNG QR data URLs using `qrcode` (encodes `instapayLink` if set, otherwise `ipaAddress`).
- `src/lib/webhooks.ts`: `signWebhookPayload`, `verifyWebhookSignature` (Stripe-style `t=<ts>,v1=<hmac>`), and `dispatchSessionWebhook` (logs to `WebhookDelivery`).
- `src/lib/telegram.ts`: `sendTelegramReviewNotification` (with Approve/Reject inline keyboard buttons), `answerTelegramCallback`, `editTelegramMessageText`.
- `src/lib/ocr.ts`: `extractReceiptWithOcr` — pluggable receipt parser supporting `OPENAI_VISION` (`gpt-4o-mini`) and `GEMINI_VISION` (`gemini-2.0-flash`).
- `src/lib/auth.ts`: `sha256`, `signAdminToken`, `verifyAdminToken`, `isAdminAuthenticated`, `validateAdminCredentials` (`timingSafeEqual`).

### API Endpoints (`src/app/api/`)
- `src/app/api/health/route.ts`: `GET` database connectivity check.
- `src/app/api/v1/sessions/route.ts`: `POST` create session (Bearer API key auth, accepts `amount`, `title`, `description`, `instapayLink`, `orderRef`, customer fields, `successUrl`, `cancelUrl`, `metadata`, `expiryMinutes`); `GET` list sessions.
- `src/app/api/v1/sessions/[id]/route.ts`: `GET` session details.
- `src/app/api/v1/sessions/[id]/cancel/route.ts`: `POST` cancel non-paid session & dispatch `payment.cancelled`.
- `src/app/api/checkout/[id]/route.ts`: `GET` public checkout payload + QR data URL + effective `instapayLink`; `POST` submit `senderIpa`, `transactionRef`, and/or `receipt` image (saved to `data/uploads/`, optional OCR auto-approve or `UNDER_REVIEW` + Telegram notification).
- `src/app/api/webhooks/sms/route.ts`: `POST` incoming bank SMS/notification webhook (`x-webhook-secret` or `?secret=`), deduplicates by reference, matches open session by `payablePiasters`, auto-approves if `autoApproveOnSmsMatch` is enabled.
- `src/app/api/webhooks/telegram/route.ts`: `POST` handles Telegram inline button callbacks (`approve:<sessionId>`, `reject:<sessionId>`).
- `src/app/api/admin/login/route.ts` & `src/app/api/admin/logout/route.ts`: Cookie-based admin auth.
- `src/app/api/admin/overview/route.ts`: `GET` aggregated KPIs, masked settings, sessions, SMS logs, webhook deliveries, API keys.
- `src/app/api/admin/sessions/route.ts`: `POST` create quick payment link from Dashboard (supports `instapayLink`).
- `src/app/api/admin/sessions/[id]/action/route.ts`: `POST` manual `approve` / `reject`.
- `src/app/api/admin/settings/route.ts`: `PATCH` update `GatewaySettings` (skips masked secret placeholders).
- `src/app/api/admin/api-keys/route.ts`: `POST` generate new `ipg_live_...` key; `PATCH` toggle/update `webhookUrl`.
- `src/app/api/admin/receipts/[filename]/route.ts`: `GET` authenticated receipt image viewer with path-traversal protection.
- `src/app/api/admin/webhooks/[id]/resend/route.ts`: `POST` retry failed/previous webhook delivery.

### UI & Config Files
- `src/app/page.tsx`: Marketing/overview landing page with Nexora & InstaPay co-branding, 3-step visual flow, and Non-Commercial vs. Nexora SaaS notice.
- `src/app/pay/[id]/page.tsx`: Bilingual (Arabic RTL / English LTR) checkout page with direct "Open InstaPay App" button (`ipn.eg`), QR code, copy IPA & payable amount, countdown timer, live 4s polling, receipt preview, and transaction submission.
- `src/app/dashboard/page.tsx`: Admin console with 4 tabs (`Payments & Approvals`, `SMS Auto-Match & Simulator`, `API Keys & Webhooks`, `Gateway Settings`) + receipt modal + payment link modal.
- `src/app/layout.tsx`, `src/app/globals.css`, `next.config.ts`, `tailwind.config.ts`, `postcss.config.mjs`, `tsconfig.json`.
- `Dockerfile`, `docker-compose.yml`, `LICENSE` (PolyForm Noncommercial 1.0.0), `package.json`, `.gitignore`, `data/uploads/.gitkeep`.
- `src/lib/__tests__/gateway.test.ts`: 8 unit tests covering money math, SMS parser (Arabic/English/Arabic-Indic/debit rejection), HMAC signatures, and `normalizeInstapayLink`.

### Verification (`fd27036`)
- `npm test`: 8/8 passing.
- `npx tsc --noEmit`: 0 errors.
- `npm run build`: Clean build of all 15 routes.
- Live E2E HTTP smoke test verified `POST /api/v1/sessions` -> `GET /api/checkout/[id]` -> `POST /api/webhooks/sms` (UTF-8 Arabic Bank SMS) -> `GET /api/v1/sessions/[id]` (`PAID` via `SMS_AUTO`).
