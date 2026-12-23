# Confirmation and its limits

The gateway confirms an order by itself only when it has good reason to believe the money arrived. Otherwise it leaves the decision to you.

## What is confirmed without you

| Message | Confirmed up to |
| --- | --- |
| Notification from the bank app you chose on a connected phone | Any amount |
| Bank SMS whose balance continues the last known one | Any amount |
| Any other SMS from your bank | The limit in Settings (1,000 EGP to begin with) |
| Anything else | Never |

## Why is there a limit for SMS?

An SMS sender name can be faked. A dishonest customer could text your phone under your bank's name with the amount of their own order. The limit is the most you could lose to one such message, so choose it with that in mind. If you leave it empty, any message confirms any amount.

## Balance check

If your bank's messages show the balance after each transaction, enter your current balance once under **Phone and buttons**. From then on, each message must show the previous balance plus the amount. A faker does not know your balance, so their message does not pass.

If a message is missed the numbers stop matching, and the limit applies until you enter the balance again.

## What waits for you

- An amount above the limit.
- A message that arrived more than a day late.
- A wrong amount, or a transfer made more than 10 minutes after the payment page expired. These appear under **Bank messages** without an order.
- A receipt or reference number sent by the customer.

Before approving, look for the money in your bank app. A receipt image proves nothing. An approval cannot be undone.

## Approve on Telegram

1. Message [@BotFather](https://t.me/BotFather) on Telegram, create a bot and copy its token.
2. Open the bot and press **Start**, or add it to a group.
3. Get the chat ID, for example from `@userinfobot`.
4. Enter the token and chat ID in **Settings** and press **Send a test message**. If nothing arrives, you see why.
5. Save the settings to turn the buttons on.

Each payment that needs review arrives in Arabic with approve and reject buttons. You are also told when the phone goes offline or your InstaPay address changes. Anyone in that chat can approve, so keep it private. The buttons need the gateway to be on `https://`.

Use a separate bot for each business. If two share one, its buttons work only for the last one that saved it.

## Receipt reading

Optional. When on, the receipt image is sent to OpenAI or Google with your own key, which returns the amount and reference number. Confirming from the image alone is off by default and is better left off, because images are easy to fake.
