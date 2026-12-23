# Connect a store

## Payment link

For one payment. Press **Payment link** in the dashboard, enter a title and an amount, and send the link to the customer.

## Fixed-price link or button

For a product or service many customers buy. Create it under **Phone and buttons**. Each customer enters a name and phone number and gets an order of their own.

- Share **the link** as it is.
- Paste **the site code** into any HTML page, or into the custom code block of WordPress, Wix and similar builders:

```html
<script src="https://gateway.example.com/button.js" data-button="btn_xxxxxxxx" data-label="Pay with InstaPay" async></script>
```

The price is stored on the gateway, so visitors cannot change it. `data-label` is optional and changes the text.

## WooCommerce

1. Download the plugin from **API and webhooks** in the dashboard.
2. In WordPress go to **Plugins > Add New > Upload Plugin**, upload the file and activate it.
3. In the gateway dashboard create an API key for the store and copy it. Leave the webhook address empty; the plugin registers its own.
4. In WordPress go to **WooCommerce > Settings > Payments > InstaPay**. Enter the gateway address `https://gateway.example.com` and the key, then save.
5. Place a test order.

The store currency must be Egyptian pounds. Order statuses:

| In the gateway | In WooCommerce |
| --- | --- |
| Paid | Processing, or Completed for digital goods |
| Needs review | On hold |
| Rejected | Failed; the customer can pay again |

If the order total changes after the customer began paying, the order is held for review and is not released by itself.

## Any other system

Use the [API](api.md) together with [webhooks](webhooks.md).
