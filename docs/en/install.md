# Install it yourself

This setup serves one business, with no Nexora account and nobody's approval. It is free for personal and non-commercial use. Commercial use needs a licence from [Nexora](https://nexora-portal.com/).

## On your computer

You need [Node.js](https://nodejs.org) 22 or newer and [Git](https://git-scm.com).

```bash
git clone https://github.com/NexoraAgency-EG/instapay-gateway.git
cd instapay-gateway
npm install
npm run setup
npm run build
npm start
```

`npm run setup` writes a `.env` file with a random password and signing key, and prepares the database. The password is printed on its last line. Open `http://localhost:3000/dashboard` and sign in as `admin`.

Everything can be tried this way except the phone and the Telegram buttons, which need an `https://` address.

## On a server

You need a Linux server with at least 2 GB of memory, [Docker](https://docs.docker.com/engine/install/), and a domain that points to it.

```bash
git clone https://github.com/NexoraAgency-EG/instapay-gateway.git
cd instapay-gateway
cp .env.example .env
openssl rand -hex 32
nano .env
```

In `.env` set:

```ini
APP_URL="https://pay.example.com"
ADMIN_PASSWORD="a long password of your own"
SESSION_SECRET="the output of the openssl command"
```

Then start it:

```bash
docker compose up -d --build
```

The gateway listens on `127.0.0.1:3000` only and needs something in front of it that provides `https://`. [Caddy](https://caddyserver.com/docs/install) is the simplest, with this in `/etc/caddy/Caddyfile`:

```text
pay.example.com {
    reverse_proxy 127.0.0.1:3000
}
```

Run `sudo systemctl reload caddy` and open `https://pay.example.com/dashboard`. If you use Nginx instead, make it send `X-Forwarded-For`, because rate limits depend on it.

> Shared hosting, Vercel and Netlify do not work. The gateway keeps its database in a file and does background work every minute, so it needs a permanent server.

## Settings

| Variable | |
| --- | --- |
| `APP_URL` | The address customers open |
| `ADMIN_USERNAME` and `ADMIN_PASSWORD` | Dashboard login |
| `SESSION_SECRET` | Signs logins. 32 characters or more. Changing it signs everyone out |
| `GATEWAY_MODE` | `single` for one business, `hosted` for [many merchants](operate.md) |
| `DATABASE_URL` | Where the database is. Docker sets it for you |
| `DEFAULT_MERCHANT_NAME` and `DEFAULT_IPA_ADDRESS` | Used on the first start only, then changed in the dashboard |
| `ALLOW_PRIVATE_WEBHOOKS` | `true` if your store is on the same private network |
| `ANDROID_APP_URL` and `WOOCOMMERCE_PLUGIN_URL` | Other download links. The latest GitHub release is used by default |

Sign-in stays locked in production while the password or key still has the value from the example file.

## Updating

Make a backup first. With Docker:

```bash
docker compose exec gateway node scripts/db-backup.mjs
git pull
docker compose up -d --build
```

Without Docker, stop the gateway, then:

```bash
npm run db:backup
git pull
npm install
npm run setup
npm run build
npm start
```

The database upgrades itself and keeps your data.

## Backups

What matters is the database and the receipt images. With Docker:

```bash
docker compose exec gateway node scripts/db-backup.mjs
docker compose cp gateway:/app/data/backups ./backups
docker compose cp gateway:/app/data/uploads ./uploads
```

Move the copies off the server. Without Docker, `npm run db:backup` writes to `data/backups`, and receipts are in `data/uploads`. Keep a copy of `.env` somewhere safe too.

To restore one:

```bash
docker compose stop gateway
docker compose run --rm --no-deps gateway sh -c "rm -f data/gateway.db-wal data/gateway.db-shm && cp data/backups/FILE.db data/gateway.db"
docker compose start gateway
```
