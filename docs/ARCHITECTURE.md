# How the code works

For people changing the code. It explains the reasons that are not visible in the code itself, which carries few comments on purpose. User documentation is in [`docs/en`](en/start.md) and [`docs/ar`](ar/start.md), and is served by the gateway at `/docs`.

## Shape

One Next.js process with one SQLite file. Two things live in its memory: rate limits (`rate-limit.ts`) and per-key locks (`lock.ts`), so scale up, not out. Two processes can still overlap for a while: managed hosts start one per host name, and the old one lives on during an update. What concerns money holds then too. Amounts are chosen inside a transaction that writes first, status changes and webhook retries are conditional updates, and an `Idempotency-Key` is unique in the database. Only rate limits get looser.

`DATA_DIR` moves receipts and backups out of the project. Managed hosts replace the project folder on every deployment, so `build-hosting.mjs` refuses to build while the data is inside it. The app itself makes a daily backup there and keeps 30 (`backup.ts`), because managed hosts do not deploy `scripts/`. The build script builds first, then backs up and migrates, so a failed build leaves the running version and its database alone. A migration must therefore still work with the previous version for the moment between the two.

Shared hosts count threads against one limit for all sites of an account, often on machines with 64 processors. `db.ts` and the scripts therefore set `TOKIO_WORKER_THREADS` to 4: left alone, the Prisma engine starts one thread per processor and can take the other sites down with it. `next.config.mjs` is not TypeScript for the same reason: `next start` would load the compiler.

| Part | Where |
| --- | --- |
| Pages | `src/app/**/page.tsx`, shared pieces in `src/components` |
| HTTP API | `src/app/api/**/route.ts`, always wrapped in `route()` from `src/lib/http.ts` |
| Rules | `src/lib` |
| Background work | `src/lib/jobs.ts`, every minute from `src/instrumentation.ts` |
| Phone app | `apps/android` |
| WooCommerce plugin | `apps/woocommerce` |

### One request

1. `src/middleware.ts` sets security headers and a per-request script nonce. It refuses changes to `/api/admin`, `/api/platform` and `/api/signup` that a browser says came from another site.
2. `route()` applies the shared limit per address and turns every error into `{ error, code }`. Throw `HttpError`, `badRequest()` or `tooMany()`. Anything else becomes a plain 500 and is logged.
3. `readJson()` limits the body to 64 KB, and `textField()` checks type and length.
4. The merchant comes from the login, API key or phone token, never from the body. Every query filters by it.

## Merchants and modes

`GATEWAY_MODE=single` has one merchant with the id `default`, created on first use. It also owns data from versions that had no merchants, and the old addresses `/api/webhooks/sms` and `/api/webhooks/telegram` still serve it. `hosted` has many, and the `ADMIN_USERNAME` login is the operator.

- Logins are checked against the database on every request, so suspending a merchant acts at once.
- `User.tokenVersion` is part of the cookie. Raising it signs that user out everywhere.
- An unknown user name is compared with a dummy hash, and signing up with a known email gives the usual answer. Neither timing nor text reveals who has an account.
- Sign-in attempts are counted per visitor, not per account, so nobody can lock a merchant out by guessing.
- bcrypt ignores everything after 72 bytes, so longer passwords are refused.
- Changing the InstaPay address notifies the Telegram chat known before the change, so a stolen login cannot hide it.

## Unique amounts

`createPaymentSession()` adds 1 to 99 piasters so that no two open orders of a merchant share an amount. It prefers an amount nobody was asked for in the last day, so a late transfer or a repeated bank message cannot land on someone else's new order. Creation runs under a lock per merchant, because two simultaneous orders would otherwise read the same free amounts. Public pages that create orders are limited per visitor, so that one person cannot use up all 99.

## From bank message to paid order

Everything goes through `processIncomingPayment()` in `incoming-payments.ts`:

1. **Repeat?** A phone gives each message an `eventId`, so a retried upload is handled once.
2. **Is it a deposit?** `sms-parser.ts` fails closed. A message counts only if it clearly says that money arrived. Failed, refunded and outgoing transfers never count, and an outgoing phrase wins over an incoming one. Fees, limits and balances are not amounts. If two figures could be the amount, there is no amount. A bare 11-digit Egyptian mobile number is never taken as a reference, because it repeats across payments. Text is first folded to one spelling (ا for أإآ, ي for ى, ه for ة), and the patterns are written that way.
3. **Who sent it?** A phone speaks only for banks chosen on it. Other forwarders use the list in Settings.
4. **Is it proven?** See below.
5. **Same transfer again?** The same reference, or the same amount from the other channel (SMS or app) within 15 minutes when one of them has no reference.
6. **Which order?** Same amount, created before the message, and not expired more than 10 minutes earlier. Bank messages lag behind the transfer. Phone clocks may differ from the server's by 2 minutes.
7. **Confirm or ask.** `markSessionPaid()` confirms. Otherwise the order goes to review with a reason.

### Why some messages are trusted more

- **App notification:** Android reports which app posted it, so an SMS cannot imitate it. Apps that show other people's text (chat, mail, browsers) are never accepted. The list is in both `AppTrust.kt` and `SHOWS_OTHERS_TEXT`.
- **SMS with a balance:** a faker does not know the merchant's balance. The first balance is typed in by the merchant and then moves only when a message continues it. It is never learned from an approved payment: a customer who really paid could have sent the matching SMS too, with a balance of their choosing, to make the next fake one pass. A known balance can be used by one message only.
- **Any other SMS:** the sender name can be faked, so the amount limit bounds the loss.

## Changing a payment's status

Use only `markSessionPaid()` and `markSessionRejected()`. Both change the row in one conditional update and report `changed`, so two simultaneous confirmations produce one webhook. A paid order never changes. A person may confirm an expired or rejected order, automation may not, except for a bank message inside the 10-minute grace.

Receipts are stored with a random name after their first bytes are checked, and the old file is deleted when a customer sends a new one. OCR can confirm an order only with a reference that no paid order has used.

## Webhooks

- `postWebhook()` in `outbound.ts` is the only way out to a merchant's address. In production it connects to public `https` addresses only, and checks the address it actually connects to, so a changed DNS answer cannot reach the server's own network.
- It uses Node's client and not `fetch`, because a redirected `POST` becomes an empty `GET` that would look delivered.
- Failed deliveries are retried after 1, 5, 30, 120 and 360 minutes with the same event `id`. A retry is claimed first by clearing `nextAttemptAt`, so it is not sent twice.
- `payment.expired` is queued and not sent at once, because expiry is noticed while somebody else's request is waiting.
- Telegram's webhook requires a secret derived from the bot token. Without it, a customer could approve their own order with the id in its URL.

## Phones

- Pairing codes sit after `#` in the address. Browsers never send that part, so codes stay out of logs.
- A phone of a suspended merchant gets `403`, not `401`. On `401` the app forgets its connection. On `403` it keeps its messages and tries again.
- Phones report every 15 minutes, and Android may delay that to save power. Only 45 minutes of silence raises an alert.
- The app shows a confirmation before pairing, because any web page can open that screen with an address of its own.
- Queued messages are dropped when the phone is paired with a different gateway, so they never reach the wrong one.

## Pages

- `LangProvider` holds the language from the `nx_lang` cookie. Write text as `t("عربي", "English")` next to where it is used. Server messages are English, and `localize()` in `messages.ts` translates them. The Telegram bot always writes in Arabic.
- `Button` and `Form` in `ui.tsx` lock from the first press until their work ends. Use them for everything that sends a request.
- Colours, corners and fonts are the tokens at the top of `globals.css`. Fonts are bundled, so building needs no internet.

## Database changes

Change `prisma/schema.prisma` and add a folder under `prisma/migrations`. Never edit a released migration. `scripts/db-deploy.mjs` runs at every start. It also recognises databases made with `prisma db push` before there were migrations, and records the first migration as already applied.

SQLite runs in WAL mode, so other processes can read while a payment is written. Each process uses one connection: SQLite has one writer at a time, and with several connections the waiting writers can hold every engine thread, so the one holding the lock cannot finish. In a test of 20 simultaneous requests that lost orders after a wait of 11 seconds; one connection answered in 43 ms. Inside `prisma.$transaction`, use only `tx`: the global client would wait for the connection the transaction holds. `db-backup.mjs` uses `VACUUM INTO`, which copies a live database consistently. Copying the file by hand does not.

## Checks before a commit

```bash
npm test
npx tsc --noEmit
npm run build
```

`AGENTS.md` lists the rules that must not be broken.
