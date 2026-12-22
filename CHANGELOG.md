# Changelog & Agent Work Log

Every change made to this repository is documented here in detail so multiple agents can collaborate safely without stepping on each other's work.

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
