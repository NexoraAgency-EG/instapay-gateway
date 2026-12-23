# Troubleshooting

## The customer paid but the order is not confirmed

Open **Bank messages** and look for the transfer:

- **The message is missing:** the phone is offline or the bank sent nothing. Check the phone under **Phone and buttons**.
- **"No order":** the amount differs from the one asked for, or the payment page had expired. Find the order, check that the money is in your account and approve it yourself.
- **"Sender is not in the allowed bank senders list":** the bank's name differs from what you entered. Copy it from the message as it is.
- **"Not a credit notification":** the gateway does not know this wording yet. Remove your private details and post it in a [GitHub issue](https://github.com/NexoraAgency-EG/instapay-gateway/issues) so it can be added.
- **The order waits for you:** the reason is written under it in **Payments**.

## The phone shows "Offline"

Check its internet connection, open the app once and exclude it from battery saving. See [Connect a phone](phone.md).

## The pairing code does not work

A code works once, for 10 minutes. Make a new one. The gateway must be on `https://` with a correct `APP_URL`.

## Webhooks do not reach your site

Look at the answer under **API and webhooks**:

- **No answer:** the address is wrong, the server is down, or it took longer than 8 seconds.
- **HTTP 301 or 302:** enter the final address. Usually a `www` or a trailing `/` is missing.
- **HTTP 400 or 401:** the signature does not match. Use the secret of the same key and the raw request body.
- **HTTP 403:** a firewall on your site blocks the request, such as Cloudflare or a security plugin.

## The API answers 401

The header must be `Authorization: Bearer ipg_live_...`. Some Apache servers remove it before your code runs. Also check that the key is not disabled.

## I cannot sign in to the dashboard

- **Too many attempts:** wait 10 minutes.
- **"Set ADMIN_PASSWORD" or "Set SESSION_SECRET":** the value is still the one from the example file. Change it in `.env` and restart.
- **Forgotten password:** on your own installation change `ADMIN_PASSWORD` in `.env` and restart. On the hosted service contact Nexora.

## `EPERM` on Windows while updating

The gateway is still running and holds a Prisma file open. Stop it, then run `npm run setup`.
