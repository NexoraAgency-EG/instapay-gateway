# Connect a phone

A small Android app reads messages from the bank you choose and passes them to the gateway. This is what confirms orders without you.

## You need

- An Android 8 or newer phone that receives your bank's SMS or has the bank's app.
- A gateway on an `https://` address. The app does not connect to `http://`.
- The phone kept on, charged and online.

## Steps

1. In the dashboard open **Phone and buttons** and download the app on the phone.
2. Android asks whether to allow installs from the browser. Allow it this once.
3. Press **Connect a phone** in the dashboard and scan the code with the phone's camera. It works once, for 10 minutes.
4. In the app, allow the permissions it asks for.
5. Choose the bank's app, the bank's SMS name, or both.
6. The phone shows as **Online** in the dashboard.

> Choose the bank's app if you can. Its notifications cannot be faked the way an SMS can, so they confirm any amount.

## What leaves the phone

Only messages that mention money, from the banks you chose. Verification codes and passwords stay on the phone. While offline, the app keeps messages and sends them when the connection returns.

## If the phone goes offline

After 45 minutes of silence the dashboard warns you, and so does [Telegram](confirmation.md) if you connected it. Review payments yourself until the phone is back.

If the app keeps stopping, exclude it from battery saving: **Phone settings > Apps > the gateway app > Battery > Unrestricted**. Xiaomi, Oppo and Huawei phones also need **Autostart** enabled.

## Other SMS forwarders

With SMS Forwarder, MacroDroid or Tasker, send each message like this:

```http
POST https://gateway.example.com/api/webhooks/sms/MERCHANT_ID
x-webhook-secret: SMS_SECRET
Content-Type: application/json

{ "sender": "CIB-EG", "message": "text of the SMS" }
```

The full address is under **Bank messages** and the secret under **Settings**. This way relies on the sender name, so add your bank to **Allowed bank sender names**.
