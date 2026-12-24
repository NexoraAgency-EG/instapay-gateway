# Getting started

This gateway lets your store take InstaPay transfers straight into your own account and tells you which order each transfer belongs to. Money goes from the customer to you. The gateway never holds it.

## Choose how to use it

| | Through Nexora | On your own machine |
| --- | --- | --- |
| Runs on | Nexora's server | Your server or computer |
| Account | [Request one](/signup); it works after approval | You create it when you install |
| Updates and backups | Nexora | You |
| Your data | On Nexora's server, separate from other merchants | Only on your machine |

It is the same code either way, with the same dashboard and API. To run it yourself, begin with [Installation](install.md) and come back here.

## Your first ten minutes

A new dashboard shows these steps and ticks them off as you go.

1. Open the [dashboard](/dashboard) and go to **Settings**.
2. Enter your business name and InstaPay address. Check every letter: customers transfer to it.
3. If the InstaPay app gives you a link (it starts with `https://ipn.eg/`), add it. Customers get a button that opens the app on your account.
4. Press **Payment link**, enter a title and an amount, then open the link to see what a customer sees.
5. Transfer a small amount from another account and approve it under **Payments**.

The gateway now works with manual approval. For automatic confirmation, [connect a phone](phone.md).

## What the customer does

1. Opens the payment page and sees an amount with piasters, such as `450.17`.
2. Transfers exactly that amount from their own InstaPay app.
3. With a phone connected, the page changes to "Payment confirmed" by itself once your bank's message arrives.
4. Without one, they send the reference number or a receipt, and you approve it.

## Why are there extra piasters?

The gateway adds 1 to 99 piasters to each order so that no two open orders share an amount. When the bank says `450.17` arrived, it knows which order that is. If a customer sends a round `450`, the order is not confirmed by itself and you review it.

## Next

- [Connect a phone](phone.md)
- [Automatic confirmation and its limits](confirmation.md)
- [Connect a store: link, button or WooCommerce](stores.md)
- [API for developers](api.md)
