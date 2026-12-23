# Security and data

## What the gateway protects you from

- **Fake payments:** a bank message confirms an order only if it comes from a sender you chose, matches the amount to the piaster, arrives while the order is open, and stays within the limit you allowed. See [Confirmation and its limits](confirmation.md).
- **Duplicates:** buttons lock from the first press until the answer. The server itself also stops one message from confirming two orders, and one payment from being confirmed twice.
- **Guessing:** sign-ins, wrong keys and payment pages are rate limited.
- **Data theft:** keys and passwords are stored as one-way hashes, and every query is limited to the merchant who owns the data.
- **Hostile sites:** no other site can embed the dashboard or send commands in your name.

## Your part

- Check your InstaPay address after every change. With Telegram connected, you get a message when it changes.
- Use a long password you use nowhere else.
- Approve a payment only after you see the money in your bank app.
- Keep API keys and webhook secrets on your server.
- If the confirmation phone is lost, disconnect it in the dashboard at once.

## Stored data

| Data | Why |
| --- | --- |
| Customer name, phone and email, if your site sends them | To recognise the order |
| InstaPay address, reference number and receipt image | To review the payment |
| Bank messages that mention money | To match transfers |

On your own installation this data stays on your machine and nothing is sent to Nexora. On the hosted service it is on Nexora's server, where the operating team can open a merchant's account to help.

Outside services receive data only if you turn them on: Telegram for approvals, and OpenAI or Google for receipt reading.

## Report a vulnerability

Please do not use GitHub Issues. Tell Nexora through [nexora-portal.com](https://nexora-portal.com/).
