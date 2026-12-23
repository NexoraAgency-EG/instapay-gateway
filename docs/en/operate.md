# Running it for many merchants

This is the `hosted` mode Nexora runs: one domain, many merchants, each with a separate dashboard and data. The licence does not allow offering this service to others without Nexora's written permission.

## Start it

1. Create a DNS `A` record that points the domain to the server.
2. Open ports 80 and 443.
3. Write `.env`:

```ini
DOMAIN="gateway.example.com"
ADMIN_USERNAME="nexora"
ADMIN_PASSWORD="a long password"
SESSION_SECRET="output of openssl rand -hex 32"
OPERATOR_TELEGRAM_BOT_TOKEN=""
OPERATOR_TELEGRAM_CHAT_ID=""
```

4. Start:

```bash
docker compose -f docker-compose.hosted.yml up -d --build
```

The `https://` certificate is created automatically. With the Telegram values filled in, you get a message for every new account request.

## Managing merchants

Sign in at `/dashboard` with the operator login. It opens `/platform`, where you can:

- **Approve or decline** requests from the "Request access" page.
- **Add a merchant** yourself. With an email you get a password to pass on. Without one, you manage the account.
- **Open dashboard** to work as that merchant.
- **Suspend** an account. Its payment pages, keys and phones stop at once and its data stays.
- **Make a new password** if they forgot it. The old one stops and all their devices are signed out.

## Daily backup

Run `crontab -e` on the server and add this line with your own path:

```text
0 3 * * * cd /opt/instapay-gateway && docker compose -f docker-compose.hosted.yml exec -T gateway node scripts/db-backup.mjs
```

Copies collect in `/app/data/backups` inside the container. Move them off the server regularly and delete old ones. Restoring works as described in [Installation](install.md), adding `-f docker-compose.hosted.yml` to each command.

## Monitoring

Point an uptime monitor at `https://gateway.example.com/api/health`. To read the log:

```bash
docker compose -f docker-compose.hosted.yml logs -f gateway
```

## Scale

It runs on one server with an SQLite database. Do not run two copies on the same data: duplicate protection and rate limits live in the memory of a single copy.
