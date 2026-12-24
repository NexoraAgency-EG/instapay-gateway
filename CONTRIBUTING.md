# المساهمة · Contributing

بلّغ عن مشكلة أو اقترح فكرة من [Issues](https://github.com/NexoraAgency-EG/instapay-gateway/issues/new/choose)، بالعربي أو الإنجليزي. الثغرات الأمنية ليها [طريق تاني](SECURITY.md).

## Before you write code

Open an issue first for anything larger than a small fix. Read [AGENTS.md](AGENTS.md) for the rules that must not break, and [ARCHITECTURE.md](docs/ARCHITECTURE.md) for the reasons behind them.

## Run it

You need Node.js 22 or later.

```bash
npm install
npm run setup
npm run dev
```

The last line of `npm run setup` shows the dashboard password.

## Before you open a pull request

```bash
npm test
npx tsc --noEmit
npm run build
```

- Add a test for every bug you fix, and for every new bank message format. Remove names, account numbers and references from real messages first.
- Write every page text in Arabic and English. Change `docs/ar` and `docs/en` together.
- Add your change to the top of [CHANGELOG.md](CHANGELOG.md).
- Never commit `.env`, a database, receipts or keys.

## Licence of your contribution

The project is under [PolyForm Noncommercial 1.0.0](LICENSE), and Nexora also licenses it commercially. By opening a pull request you confirm that the work is yours, and you allow Nexora to publish and license it under both.
