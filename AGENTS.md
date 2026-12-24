# AGENTS.md — Collaboration & Handoff Guide

This repository (**InstaPay Open Gateway** by **Nexora Agency**) is worked on by multiple AI agents and human developers. Read this file and `CHANGELOG.md` **before** modifying any code so agents do not conflict with or undo each other's changes.

---

## Mandatory Handoff Protocol

1. **Read `CHANGELOG.md` first** before starting work to see the latest commits, active conventions, and recently modified files.
2. **Pull latest `main`** (`git pull origin main`) before branching or editing if working against the remote repository.
3. **Log every change in `CHANGELOG.md`** before committing:
   - Date & commit summary
   - Exact files created, modified, or deleted
   - Schema / API / env changes and migration notes
   - Verification results (`npm test`, `npx tsc --noEmit`, `npm run build`)
4. **Keep `main` buildable**: Never commit without running:
   - `npm test`
   - `npx tsc --noEmit`
   - `npm run build`

---

## Critical Project Invariants (Do Not Break)

1. **Licensing & Branding**:
   - License is **`PolyForm-Noncommercial-1.0.0`** (`LICENSE`) — **source-available for personal/non-commercial use only**; commercial/SaaS use is reserved for **Nexora Agency** (`https://nexora-portal.com/`). Do **not** revert `LICENSE` or `package.json` back to MIT/Apache.
   - Official brand assets live in `public/logos/` (`instapay-dark.png`, `instapay-light.png`, `nexora-dark.png`, `nexora-light.png`) and are rendered via `src/components/BrandLogos.tsx`. Do not replace them with placeholder SVGs.
2. **Integer Piasters for Money**:
   - All monetary amounts in Prisma (`amountPiasters`, `uniqueSuffixPiasters`, `payablePiasters`, `parsedAmountPiasters`) MUST remain **integer piasters** (`100` piasters = `1.00 EGP`). Use helpers in `src/lib/money.ts`.
3. **Offline-Safe Next.js Build**:
   - Do **not** add `next/font/google` in `src/app/layout.tsx` unless offline/self-hosted fonts are used, because `next build` must succeed without internet access (and inside Docker).
   - `next.config.mjs` sets `output: process.env.NEXT_STANDALONE === "true" ? "standalone" : undefined` so `npm run start` works locally while `Dockerfile` builds standalone.
4. **Windows Prisma Engine Lock Note**:
   - On Windows, if a running `next dev` / `next start` / `node` process holds `node_modules/.prisma/client/query_engine-windows.dll.node`, `npx prisma generate` may fail with `EPERM: operation not permitted, rename ...`. Stop running Node servers before running `npx prisma generate` or `npm run db:deploy`.
5. **Per-Session vs. Global InstaPay Link**:
   - Checkout resolves `effectiveInstapayLink = session.instapayLink || settings.instapayLink || null` in `src/app/api/checkout/[id]/route.ts`. Preserve this precedence and use `normalizeInstapayLink()` in `src/lib/sessions.ts` to block unsafe schemes (`javascript:`, etc.).
6. **Never Commit Runtime Secrets or Local Artifacts**:
   - `.env`, `prisma/dev.db`, `data/uploads/*` (except `.gitkeep`), `.next/`, and `tsconfig.tsbuildinfo` are gitignored. Keep them untracked.
7. **Payment Confirmation Fails Closed**:
   - Change session status to paid/rejected only through `markSessionPaid()` / `markSessionRejected()` in `src/lib/sessions.ts`; both are atomic and never reverse a `PAID` session.
   - The SMS parser must ignore anything not clearly an incoming, completed transfer. Add a test for every new bank wording.
   - Automatic approval must respect `allowedSmsSenders` and `maxAutoApprovePiasters` (`src/lib/auto-approve.ts`). An empty sender list means review, never approval.
   - Only two proofs may exceed `maxAutoApprovePiasters`: a notification from a bank app chosen on a paired phone, and an SMS whose balance continues the last proven one (`src/lib/balance.ts`). Never learn a balance from an unproven message, not even after a person approves the payment.
   - Notifications of messaging, mail and browser apps are never trusted. Keep `AppTrust.kt` and `SHOWS_OTHERS_TEXT` in `src/lib/incoming-payments.ts` in step.
   - All bank messages go through `processIncomingPayment()`. Do not add a second matching path.
   - No working secret, password or API key may be hard-coded in the repository. Published values are listed in `src/lib/secrets.ts` and stay refused.

8. **Every Record Belongs to One Merchant**:
   - Every query on merchant data must filter by `merchantId`, including lookups by id. Take it only from `getMerchantId()` / `getAuth()` (dashboard), `authenticateApiKey()` (API), the device token, or the record itself on public pages. Never from a request body.
   - Add a case to `src/lib/__tests__/merchants.test.ts` for every new route that reads or changes merchant data.
   - A merchant that is not `ACTIVE` must be refused everywhere: login, API, phones, checkout, buttons, SMS and Telegram.
   - `GATEWAY_MODE` (`src/lib/mode.ts`): `single` must keep working alone, with no approval and no contact with Nexora. Operator and signup routes exist only in `hosted`.
   - Webhooks to merchant addresses go only through `postWebhook()` (`src/lib/outbound.ts`), which blocks private addresses in production.
9. **Database Changes Are Migrations**:
   - Change `prisma/schema.prisma`, then add a folder in `prisma/migrations/`. Apply with `npm run db:deploy`. Do not use `prisma db push` on real data, and do not edit a released migration.

10. **Few Comments, Real Documentation**:
   - Comment only what would look like a mistake without it. Reasons belong in `docs/ARCHITECTURE.md`.
   - `docs/ar` and `docs/en` are shown at `/docs` and must keep the same pages, sections and examples (`docs.test.ts` checks this). Update both, and `src/lib/openapi.ts`, with every API change.
11. **Pages and Requests**:
   - Follow the tokens in `src/app/globals.css`; reuse `src/components/{ui,Shell}.tsx`. Every page is Arabic and English through `t("عربي", "English")`.
   - Anything that sends a request uses `Button` or `Form` from `ui.tsx`, which block repeated presses.
   - Every API route is wrapped in `route()` (`src/lib/http.ts`) and answers errors as `{ error, code }`.

---

## Architecture Map

| Area | Files | Responsibility |
| --- | --- | --- |
| Database | `prisma/schema.prisma`, `prisma/seed.ts`, `src/lib/db.ts` | 11 models (`Merchant`, `User`, `GatewaySettings`, `ApiKey`, `PaymentSession`, `IncomingSmsLog`, `WebhookDelivery`, `Device`, `DevicePairing`, `BankBalance`, `PayButton`) |
| Merchants & Modes | `src/lib/merchants.ts`, `src/lib/mode.ts`, `src/lib/api-auth.ts`, `src/app/api/{signup,platform}/**`, `src/app/{signup,platform}/**` | Accounts, approval, suspension, operator console, single/hosted mode |
| Deployment | `Dockerfile`, `docker-compose.yml`, `docker-compose.hosted.yml`, `deploy/Caddyfile`, `scripts/*.mjs` | Self-host, hosted and managed Node.js hosting setups, database upgrade and backup |
| Core Engine | `src/lib/sessions.ts`, `src/lib/money.ts`, `src/lib/qr.ts` | Session creation, unique piaster suffixing, expiry, QR generation, URL validation |
| Verification | `src/lib/sms-parser.ts`, `src/lib/auto-approve.ts`, `src/lib/ocr.ts`, `src/lib/telegram.ts` | Auto-approval limits, Arabic/English bank SMS parser, OpenAI/Gemini Vision OCR adapter, Telegram Bot review alerts |
| Automation | `src/lib/incoming-payments.ts`, `src/lib/balance.ts`, `src/lib/devices.ts`, `src/lib/jobs.ts`, `src/instrumentation.ts` | Trust rules and matching, balance proof, phone pairing/heartbeat/offline alert, one-minute jobs (expiry, webhook retries, offline check) |
| Phone API | `src/app/api/device/**`, `src/app/pair/page.tsx` | One-time pairing, bank messages, heartbeat |
| Payment Buttons | `src/app/api/buttons/**`, `src/app/buy/[id]/page.tsx`, `public/button.js` | Fixed-price reusable links and the website button |
| Android App | `apps/android/` | Kotlin app: reads chosen bank SMS and notifications, offline queue |
| WooCommerce | `apps/woocommerce/nexora-instapay-gateway/` | Payment method for classic and block checkout |
| Security & Webhooks | `src/lib/auth.ts`, `src/lib/secrets.ts`, `src/lib/webhooks.ts`, `src/lib/outbound.ts` | Signed admin cookie auth, SHA-256 API keys, HMAC-SHA256 webhook signing & delivery logging |
| Merchant REST API | `src/app/api/v1/sessions/**` | `POST /api/v1/sessions`, `GET /api/v1/sessions`, `GET /api/v1/sessions/[id]`, `POST .../cancel` |
| Checkout & Webhooks | `src/app/api/checkout/[id]/route.ts`, `src/app/api/webhooks/{sms,telegram}/[merchantId]/route.ts`, `src/app/api/health/route.ts` | Public checkout state/upload, incoming SMS matching, Telegram callback handler, healthcheck |
| Admin API | `src/app/api/admin/**` | Login/logout, overview stats, manual payment links, approve/reject, settings, API keys, receipt proxy, webhook resend |
| Request Protection | `src/middleware.ts`, `src/lib/{http,rate-limit,lock,session-input,receipts}.ts` | Security headers, cross-site refusal, limits, error format, input checks, one-at-a-time work |
| UI | `src/app/**/page.tsx`, `src/app/dashboard/*Tab.tsx`, `src/components/{ui,Shell,LangProvider,BrandLogos}.tsx`, `src/lib/{lang,client}.ts` | Landing, checkout, dashboard, operator console, shared parts, two languages |
| Documentation | `docs/**`, `src/app/docs/**`, `src/lib/{docs,openapi}.ts`, `src/app/openapi.json/route.ts` | User guide, API reference, OpenAPI file, internal design |
| Repository | `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, `.github/{ISSUE_TEMPLATE,pull_request_template.md}` | How others report and contribute |
| CI | `.github/workflows/ci.yml` | Tests, build, both Docker setups, Android app, plugin syntax |
| Tests | `src/lib/__tests__/*.test.ts` | Unit and route tests via `tsx --test` (`npm test`) |
